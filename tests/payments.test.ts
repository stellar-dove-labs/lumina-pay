import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { Account, Asset, Keypair, Memo, Networks, Operation, TransactionBuilder, type Transaction } from "@stellar/stellar-sdk";
import {
  buildInvoicePaymentTransaction,
  ensurePaymentTotalsConserved,
  normalizeHorizonSubmissionError,
  prepareInvoicePayment,
  submitSignedInvoicePayment,
  type PaymentAccountSnapshot,
} from "../src/lib/stellar/payments.js";
import type { InvoicePayload } from "../src/lib/stellar/types.js";

const ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const ROOT = { base_fee_in_stroops: "100", base_reserve_in_stroops: "5000000" };

function snapshot(
  address: string,
  options: { xlm?: string; usdc?: string | null; sequence?: string; subentries?: number } = {}
): PaymentAccountSnapshot {
  const balances: Array<{
    asset_type: string;
    asset_code?: string;
    asset_issuer?: string;
    balance: string;
    selling_liabilities?: string;
  }> = [
    { asset_type: "native", balance: options.xlm ?? "20.0000000", selling_liabilities: "0.0000000" },
  ];
  if (options.usdc !== null) {
    balances.push({
      asset_type: "credit_alphanum4",
      asset_code: "USDC",
      asset_issuer: ISSUER,
      balance: options.usdc ?? "100.0000000",
      selling_liabilities: "0.0000000",
    });
  }
  return {
    root: ROOT,
    account: {
      account_id: address,
      sequence: options.sequence ?? "9001",
      subentry_count: options.subentries ?? 0,
      num_sponsoring: 0,
      num_sponsored: 0,
      balances,
    },
  };
}

function invoice(destination: string): InvoicePayload {
  return {
    version: 1,
    id: "INV-42",
    title: "Security review",
    issuerName: "Lumina Merchant",
    network: "testnet",
    destination,
    assetCode: "USDC",
    assetIssuer: ISSUER,
    memo: "INV-42",
    items: [{ description: "Review", quantity: 2, unitPrice: "12.3456789" }],
  };
}

describe("classic Stellar payment checkout", () => {
  it("builds an exact issuer-bound transaction after account checks", () => {
    const sourceKey = Keypair.random();
    const destination = Keypair.random().publicKey();
    const prepared = buildInvoicePaymentTransaction(
      invoice(destination),
      sourceKey.publicKey(),
      snapshot(sourceKey.publicKey()),
      new Map([[destination, snapshot(destination)]])
    );
    const tx = TransactionBuilder.fromXDR(prepared.transactionXdr, Networks.TESTNET) as Transaction;
    assert.equal(tx.source, sourceKey.publicKey());
    assert.equal(tx.operations.length, 1);
    assert.equal((tx.operations[0] as { amount: string }).amount, "24.6913578");
    assert.equal(Buffer.from(tx.memo.value as Uint8Array).toString("utf8"), "INV-42");
    assert.equal(prepared.assetIssuer, ISSUER);
    assert.equal(ensurePaymentTotalsConserved(prepared), true);
  });

  it("builds an atomic split and conserves every stroop", () => {
    const sourceKey = Keypair.random();
    const recipientA = Keypair.random().publicKey();
    const recipientB = Keypair.random().publicKey();
    const splitInvoice: InvoicePayload = {
      ...invoice(recipientA),
      items: [{ description: "One stroop", quantity: 1, unitPrice: "0.0000001" }],
      splits: [
        { label: "A", address: recipientA, shareBps: 5_000 },
        { label: "B", address: recipientB, shareBps: 5_000 },
      ],
    };
    const prepared = buildInvoicePaymentTransaction(
      splitInvoice,
      sourceKey.publicKey(),
      snapshot(sourceKey.publicKey()),
      new Map([
        [recipientA, snapshot(recipientA)],
        [recipientB, snapshot(recipientB)],
      ])
    );
    const tx = TransactionBuilder.fromXDR(prepared.transactionXdr, Networks.TESTNET) as Transaction;
    assert.equal(tx.operations.length, 1);
    assert.equal(prepared.expectedPayments[0]?.destination, recipientA);
    assert.equal(prepared.expectedPayments[0]?.minimumAmount, "0.0000001");
    assert.equal(ensurePaymentTotalsConserved(prepared), true);
  });

  it("blocks missing trustlines, insufficient balances, and unactivated recipients", () => {
    const sourceKey = Keypair.random();
    const destination = Keypair.random().publicKey();
    const invoiceValue = invoice(destination);
    assert.throws(
      () => buildInvoicePaymentTransaction(
        invoiceValue,
        sourceKey.publicKey(),
        snapshot(sourceKey.publicKey(), { usdc: null }),
        new Map([[destination, snapshot(destination)]])
      ),
      /no USDC trustline/
    );
    assert.throws(
      () => buildInvoicePaymentTransaction(
        invoiceValue,
        sourceKey.publicKey(),
        snapshot(sourceKey.publicKey(), { usdc: "1.0000000" }),
        new Map([[destination, snapshot(destination)]])
      ),
      /Insufficient available USDC/
    );
    assert.throws(
      () => buildInvoicePaymentTransaction(
        invoiceValue,
        sourceKey.publicKey(),
        snapshot(sourceKey.publicKey()),
        new Map()
      ),
      /Could not load recipient account/
    );
  });

  it("checks native reserve and fees before an XLM payment", () => {
    const sourceKey = Keypair.random();
    const destination = Keypair.random().publicKey();
    const xlmInvoice: InvoicePayload = {
      ...invoice(destination),
      assetCode: "XLM",
      assetIssuer: undefined,
      items: [{ description: "Payment", quantity: 1, unitPrice: "4.1" }],
    };
    assert.throws(
      () => buildInvoicePaymentTransaction(
        xlmInvoice,
        sourceKey.publicKey(),
        snapshot(sourceKey.publicKey(), { xlm: "5.0000000", usdc: null }),
        new Map([[destination, snapshot(destination, { usdc: null })]])
      ),
      /Insufficient XLM.*reserve and transaction fee/
    );
  });

  it("rejects expired invoices before constructing a transaction", () => {
    const sourceKey = Keypair.random();
    const destination = Keypair.random().publicKey();
    assert.throws(
      () => buildInvoicePaymentTransaction(
        { ...invoice(destination), dueDate: "2020-01-01" },
        sourceKey.publicKey(),
        snapshot(sourceKey.publicKey()),
        new Map([[destination, snapshot(destination)]])
      ),
      /invoice has expired/
    );
  });

  it("preflights Horizon account lookups and reports a missing destination", async () => {
    const sourceKey = Keypair.random();
    const destination = Keypair.random().publicKey();
    const source = snapshot(sourceKey.publicKey());
    const fetchMock = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/")) return Response.json(ROOT);
      if (url.endsWith(`/accounts/${sourceKey.publicKey()}`)) return Response.json(source.account);
      return new Response("not found", { status: 404 });
    }) as typeof fetch;
    await assert.rejects(
      () => prepareInvoicePayment(invoice(destination), sourceKey.publicKey(), fetchMock),
      /not funded on this Stellar network/
    );
  });

  it("submits only the reviewed transaction and surfaces Horizon result codes", async () => {
    const sourceKey = Keypair.random();
    const destination = Keypair.random().publicKey();
    const prepared = buildInvoicePaymentTransaction(
      invoice(destination),
      sourceKey.publicKey(),
      snapshot(sourceKey.publicKey()),
      new Map([[destination, snapshot(destination)]])
    );
    const signed = TransactionBuilder.fromXDR(prepared.transactionXdr, Networks.TESTNET) as Transaction;
    signed.sign(sourceKey);
    let submitted = false;
    const hash = "b".repeat(64);
    const result = await submitSignedInvoicePayment(prepared, signed.toXDR(), {
      async submit(transaction) {
        submitted = true;
        assert.ok("source" in transaction);
        if ("source" in transaction) assert.equal(transaction.source, sourceKey.publicKey());
        return { hash };
      },
    });
    assert.equal(result, hash);
    assert.equal(submitted, true);

    const changed = new TransactionBuilder(new Account(sourceKey.publicKey(), "9001"), {
      fee: "100",
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(Operation.payment({
        destination,
        asset: new Asset("USDC", ISSUER),
        amount: "24.6913578",
      }))
      .addMemo(Memo.text("CHANGED"))
      .setTimeout(120)
      .build();
    changed.sign(sourceKey);
    await assert.rejects(
      () => submitSignedInvoicePayment(prepared, changed.toXDR(), { async submit() { throw new Error("must not submit"); } }),
      /differs from the reviewed payment details/
    );

    const message = normalizeHorizonSubmissionError({
      response: { data: { extras: { result_codes: { transaction: "tx_failed", operations: ["op_no_trust"] } } } },
    });
    assert.equal(message, "Horizon rejected the transaction (tx_failed / op_no_trust).");
  });
});
