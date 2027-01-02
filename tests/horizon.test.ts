import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FetchLike, verifyPaymentReceipt } from "../src/lib/stellar/horizon.js";

const VALID_HASH = "a".repeat(64);
const DEST = "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO";
const SENDER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

function createHorizonMock(
  txPayload: Record<string, unknown>,
  opsRecords: Record<string, unknown>[]
): FetchLike {
  return (async (url: string | URL | Request) => {
    const u = String(url);
    if (u.endsWith(`/transactions/${VALID_HASH}`)) {
      return { ok: true, status: 200, json: async () => txPayload } as Response;
    }
    if (u.includes(`/transactions/${VALID_HASH}/operations`)) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ _embedded: { records: opsRecords } }),
      } as Response;
    }
    return { ok: false, status: 404, json: async () => ({}) } as Response;
  }) as FetchLike;
}

describe("Horizon receipt verification", () => {
  it("verifies a matching USDC settlement with exact memo and amount", async () => {
    const fetchMock = createHorizonMock(
      { successful: true, ledger: 6367100, created_at: "2026-12-21T12:00:00Z", memo: "INV-42" },
      [
        {
          type: "payment",
          from: SENDER,
          to: DEST,
          asset_type: "credit_alphanum4",
          asset_code: "USDC",
          asset_issuer: SENDER,
          amount: "250.0000000",
        },
      ]
    );

    const res = await verifyPaymentReceipt(
      {
        txHash: VALID_HASH,
        network: "testnet",
        expectedDestination: DEST,
        expectedAssetCode: "USDC",
        expectedAssetIssuer: SENDER,
        expectedMinAmount: "250.00",
        expectedMemo: "INV-42",
      },
      fetchMock
    );

    assert.equal(res.verified, true);
    assert.equal(res.reasons.length, 0);
    assert.equal(res.matchedPayment?.amount, "250.0000000");
  });

  it("rejects underpaid transactions and memo mismatches", async () => {
    const fetchMock = createHorizonMock(
      { successful: true, ledger: 6367101, memo: "WRONG-MEMO" },
      [
        {
          type: "payment",
          from: SENDER,
          to: DEST,
          asset_type: "credit_alphanum4",
          asset_code: "USDC",
          amount: "100.0000000",
        },
      ]
    );

    const res = await verifyPaymentReceipt(
      {
        txHash: VALID_HASH,
        network: "testnet",
        expectedDestination: DEST,
        expectedAssetCode: "USDC",
        expectedAssetIssuer: SENDER,
        expectedMinAmount: "250.00",
        expectedMemo: "INV-42",
      },
      fetchMock
    );

    assert.equal(res.verified, false);
    assert.equal(res.reasons.length, 2);
  });

  it("rejects invalid transaction hash format before hitting Horizon", async () => {
    const res = await verifyPaymentReceipt({ txHash: "short-hash", network: "testnet" });
    assert.equal(res.verified, false);
    assert.ok(res.reasons[0]?.includes("64-character"));
  });

  it("requires the exact issuer for issued-asset receipt checks", async () => {
    const fetchMock = createHorizonMock(
      { successful: true, memo: "INV-42" },
      [{
        type: "payment",
        from: SENDER,
        to: DEST,
        asset_type: "credit_alphanum4",
        asset_code: "USDC",
        asset_issuer: SENDER,
        amount: "250.0000000",
      }]
    );
    const result = await verifyPaymentReceipt(
      { txHash: VALID_HASH, network: "testnet", expectedAssetCode: "USDC" },
      fetchMock
    );
    assert.equal(result.verified, false);
    assert.match(result.reasons[0] ?? "", /exact issuer/);
  });

  it("verifies every operation in an atomic split payment", async () => {
    const fetchMock = createHorizonMock(
      { successful: true, ledger: 6367102, memo: "INV-SPLIT" },
      [
        {
          type: "payment",
          from: SENDER,
          to: DEST,
          asset_type: "credit_alphanum4",
          asset_code: "USDC",
          asset_issuer: SENDER,
          amount: "125.0000000",
        },
        {
          type: "payment",
          from: SENDER,
          to: SENDER,
          asset_type: "credit_alphanum4",
          asset_code: "USDC",
          asset_issuer: SENDER,
          amount: "125.0000000",
        },
      ]
    );
    const result = await verifyPaymentReceipt(
      {
        txHash: VALID_HASH,
        network: "testnet",
        expectedAssetCode: "USDC",
        expectedAssetIssuer: SENDER,
        expectedMinAmount: "250.00",
        expectedMemo: "INV-SPLIT",
        expectedPayments: [
          { destination: DEST, minimumAmount: "125.00" },
          { destination: SENDER, minimumAmount: "125.00" },
        ],
      },
      fetchMock
    );
    assert.equal(result.verified, true);
    assert.equal(result.matchedPayments?.length, 2);
  });

  it("turns malformed Horizon payment amounts into a failed receipt", async () => {
    const fetchMock = createHorizonMock(
      { successful: true },
      [{ type: "payment", from: SENDER, to: DEST, asset_type: "native", amount: "NaN" }]
    );
    const result = await verifyPaymentReceipt(
      { txHash: VALID_HASH, network: "testnet", expectedDestination: DEST, expectedAssetCode: "XLM" },
      fetchMock
    );
    assert.equal(result.verified, false);
    assert.match(result.reasons[0] ?? "", /No payment operation matched/);
  });

  it("rejects non-text memo types when an expected MEMO_TEXT is required", async () => {
    const fetchMock = createHorizonMock(
      { successful: true, ledger: 6367103, memo_type: "id", memo: "12345" },
      [
        {
          type: "payment",
          from: SENDER,
          to: DEST,
          asset_type: "native",
          amount: "50.0000000",
        },
      ]
    );

    const result = await verifyPaymentReceipt(
      {
        txHash: VALID_HASH,
        network: "testnet",
        expectedDestination: DEST,
        expectedAssetCode: "XLM",
        expectedMinAmount: "50.00",
        expectedMemo: "12345",
      },
      fetchMock
    );

    assert.equal(result.verified, false);
    assert.match(result.reasons[0] ?? "", /Memo type mismatch/);
  });

  it("requests up to 200 operations so full Stellar transactions are not truncated", async () => {
    const seenUrls: string[] = [];
    const fetchMock: FetchLike = (async (url: string | URL | Request) => {
      const u = String(url);
      seenUrls.push(u);
      if (u.endsWith(`/transactions/${VALID_HASH}`)) {
        return { ok: true, status: 200, json: async () => ({ successful: true }) } as Response;
      }
      if (u.includes(`/transactions/${VALID_HASH}/operations`)) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            _embedded: {
              records: [
                {
                  type: "payment",
                  from: SENDER,
                  to: DEST,
                  asset_type: "native",
                  amount: "10.0000000",
                },
              ],
            },
          }),
        } as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    }) as FetchLike;

    const result = await verifyPaymentReceipt(
      {
        txHash: VALID_HASH,
        network: "testnet",
        expectedDestination: DEST,
        expectedAssetCode: "XLM",
        expectedMinAmount: "10.00",
      },
      fetchMock
    );

    assert.equal(result.verified, true);
    assert.ok(seenUrls.some((u) => u.endsWith(`/transactions/${VALID_HASH}/operations?limit=200`)));
  });

  it("rejects malformed expectedPayments entries safely without throwing", async () => {
    const result = await verifyPaymentReceipt({
      txHash: VALID_HASH,
      network: "testnet",
      expectedPayments: [null as unknown as { destination: string; minimumAmount: string }],
    });

    assert.equal(result.verified, false);
    assert.match(result.reasons[0] ?? "", /Expected payment amount or destination is invalid/);
  });
});
