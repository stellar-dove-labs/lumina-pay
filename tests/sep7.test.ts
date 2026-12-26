import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildSep7PayUri,
  buildInvoiceSep7Uri,
  decodeInvoicePayload,
  encodeInvoicePayload,
} from "../src/lib/stellar/sep7.js";
import type { InvoicePayload } from "../src/lib/stellar/types.js";

const SAMPLE_INVOICE: InvoicePayload = {
  version: 1,
  id: "INV-2026-42",
  title: "Protocol Security Audit",
  issuerName: "Stellar Dove Labs",
  network: "testnet",
  destination: "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO",
  assetCode: "USDC",
  memo: "INV-2026-42",
  items: [{ description: "Core Review", quantity: 2, unitPrice: "125.00" }],
};

describe("SEP-7 URI & stateless invoice payload codec", () => {
  it("encodes and decodes invoice payloads losslessly", () => {
    const encoded = encodeInvoicePayload(SAMPLE_INVOICE);
    const decoded = decodeInvoicePayload(encoded);
    assert.deepEqual(decoded, SAMPLE_INVOICE);
  });

  it("builds compliant web+stellar:pay URI with USDC issuer and testnet passphrase", () => {
    const uri = buildInvoiceSep7Uri(SAMPLE_INVOICE);
    assert.ok(uri.startsWith("web+stellar:pay?"));
    assert.ok(uri.includes("amount=250.00"));
    assert.ok(uri.includes("asset_code=USDC"));
    assert.ok(uri.includes("asset_issuer=GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"));
    assert.ok(uri.includes("memo=INV-2026-42"));
    assert.ok(uri.includes("network_passphrase=Test+SDF+Network"));
  });

  it("rejects tampered or malformed payloads safely", () => {
    assert.throws(() => decodeInvoicePayload("not-valid-base64!!!"), /Malformed/);
    const badJson = Buffer.from(JSON.stringify({ version: 99 })).toString("base64url");
    assert.throws(() => decodeInvoicePayload(badJson), /Unsupported invoice payload version/);
  });

  it("rejects oversized, prototype-shaped, and malformed invoice data", () => {
    assert.throws(() => decodeInvoicePayload("A".repeat(16 * 1024 + 1)), /Malformed/);
    const unsafe = Buffer.from(JSON.stringify({ ...SAMPLE_INVOICE, constructor: { prototype: {} } })).toString("base64url");
    assert.throws(() => decodeInvoicePayload(unsafe), /unsupported invoice fields/);
    const invalidQuantity = Buffer.from(
      JSON.stringify({ ...SAMPLE_INVOICE, items: [{ description: "Work", quantity: "1", unitPrice: "1" }] })
    ).toString("base64url");
    assert.throws(() => decodeInvoicePayload(invalidQuantity), /quantity must be an integer/);
  });

  it("rejects invalid memo bytes, dates, and asset issuer identities", () => {
    const emojiMemo = Buffer.from(JSON.stringify({ ...SAMPLE_INVOICE, memo: "😀".repeat(8) })).toString("base64url");
    assert.throws(() => decodeInvoicePayload(emojiMemo), /28 UTF-8 bytes/);
    const impossibleDate = Buffer.from(JSON.stringify({ ...SAMPLE_INVOICE, dueDate: "2026-02-31" })).toString("base64url");
    assert.throws(() => decodeInvoicePayload(impossibleDate), /YYYY-MM-DD/);
    const badIssuer = Buffer.from(JSON.stringify({ ...SAMPLE_INVOICE, assetIssuer: "G".repeat(56) })).toString("base64url");
    assert.throws(() => decodeInvoicePayload(badIssuer), /asset issuer/);
  });

  it("does not create single-recipient SEP-7 links for split invoices", () => {
    const splitInvoice: InvoicePayload = {
      ...SAMPLE_INVOICE,
      splits: [
        { label: "Primary", address: SAMPLE_INVOICE.destination, shareBps: 6_000 },
        { label: "Partner", address: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5", shareBps: 4_000 },
      ],
    };
    assert.throws(() => buildInvoiceSep7Uri(splitInvoice), /do not support multi-recipient/);
    assert.throws(
      () => buildSep7PayUri({ destination: SAMPLE_INVOICE.destination, amount: "1", assetCode: "USDC" }),
      /exact asset issuer/
    );
  });
});
