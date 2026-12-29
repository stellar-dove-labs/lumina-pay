import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  computeInvoiceTotalStroops,
  computeSplitAllocations,
  formatStroops,
  isValidStellarAddress,
  isValidStellarAccount,
  isValidMemoText,
  parseAmountToStroops,
} from "../src/lib/stellar/validation.js";

const ADDR_A = "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO";
const ADDR_B = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const ADDR_C = "CDAHKYZJN6N62JRA44V3ARI3CUL4236QM2HRHISOFS5QBLRWMHW3WYST";

describe("Exact stroop & split validation math", () => {
  it("parses and formats decimal amounts without floating-point drift", () => {
    const a = parseAmountToStroops("0.1");
    const b = parseAmountToStroops("0.2");
    assert.equal(a + b, parseAmountToStroops("0.3"));
    assert.equal(formatStroops(a + b, 2), "0.30");
    assert.equal(formatStroops(parseAmountToStroops("123.4567891"), 2), "123.4567891");
  });

  it("computes itemized invoice totals accurately", () => {
    const total = computeInvoiceTotalStroops([
      { description: "Audit", quantity: 2, unitPrice: "225.50" },
      { description: "Gas tuning", quantity: 3, unitPrice: "33.3333333" },
    ]);
    assert.equal(formatStroops(total, 2), "550.9999999");
  });

  it("allocates basis-point splits with exact conservation invariant", () => {
    const total = 100n; // 100 stroops across 33.33% / 33.33% / 33.34%
    const { allocations, dustStroops } = computeSplitAllocations(total, [
      { label: "Alice", address: ADDR_A, shareBps: 3_333 },
      { label: "Bob", address: ADDR_B, shareBps: 3_333 },
      { label: "Vault", address: ADDR_C, shareBps: 3_334 },
    ]);
    const sum = allocations.reduce((s, a) => s + a.amountStroops, 0n);
    assert.equal(sum + dustStroops, total);
    assert.equal(dustStroops, 1n);
  });

  it("rejects invalid addresses, duplicate split recipients, and non-100% splits", () => {
    assert.equal(isValidStellarAddress(ADDR_A), true);
    assert.equal(isValidStellarAddress(ADDR_C), true);
    assert.equal(isValidStellarAddress("INVALID"), false);

    assert.throws(
      () =>
        computeSplitAllocations(1000n, [
          { label: "A", address: ADDR_A, shareBps: 6_000 },
          { label: "B", address: ADDR_B, shareBps: 3_000 },
        ]),
      /must total 10000 bps/
    );

    assert.throws(
      () =>
        computeSplitAllocations(1000n, [
          { label: "A", address: ADDR_A, shareBps: 5_000 },
          { label: "Dup", address: ADDR_A, shareBps: 5_000 },
        ]),
      /Duplicate split recipient/
    );
  });

  it("checks StrKey checksums and keeps Soroban contracts distinct from accounts", () => {
    assert.equal(isValidStellarAccount(ADDR_A), true);
    assert.equal(isValidStellarAccount(ADDR_C), false);
    assert.equal(isValidStellarAddress(ADDR_C), true);
    assert.equal(isValidStellarAccount(`${ADDR_A.slice(0, -1)}A`), false);
  });

  it("validates Stellar memo byte limits and signed 64-bit amount bounds", () => {
    assert.equal(isValidMemoText("😀".repeat(7)), true);
    assert.equal(isValidMemoText("😀".repeat(8)), false);
    assert.equal(isValidMemoText("INV\n42"), false);
    assert.equal(parseAmountToStroops("922337203685.4775807"), (1n << 63n) - 1n);
    assert.throws(() => parseAmountToStroops("922337203685.4775808"), /maximum/);
  });

  it("rejects unsafe quantities and overflowing item totals", () => {
    assert.throws(
      () => computeInvoiceTotalStroops([{ description: "Too many", quantity: Number.MAX_SAFE_INTEGER, unitPrice: "1" }]),
      /Invalid quantity/
    );
    assert.throws(
      () => computeInvoiceTotalStroops([{ description: "Too large", quantity: 2, unitPrice: "922337203685.4775807" }]),
      /maximum supported/
    );
  });
});
