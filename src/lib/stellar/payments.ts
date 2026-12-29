import {
  Account,
  Asset,
  Horizon,
  Memo,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";

import type { InvoicePayload, StellarNetwork } from "./types.js";
import { STELLAR_NETWORKS } from "./types.js";
import {
  computeInvoiceTotalStroops,
  computeSplitAllocations,
  formatStroops,
  isValidStellarAccount,
  parseAmountToStroops,
} from "./validation.js";

export type PaymentFetch = typeof fetch;

interface HorizonBalance {
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
  balance: string;
  selling_liabilities?: string;
}

interface HorizonAccount {
  account_id: string;
  sequence: string;
  subentry_count: number;
  num_sponsoring?: number;
  num_sponsored?: number;
  balances: HorizonBalance[];
}

interface HorizonRoot {
  base_fee_in_stroops: string;
  base_reserve_in_stroops: string;
}

export interface ExpectedInvoicePayment {
  destination: string;
  minimumAmount: string;
}

export interface PreparedInvoicePayment {
  network: StellarNetwork;
  source: string;
  transactionXdr: string;
  transactionHash: string;
  assetCode: string;
  assetIssuer?: string;
  totalAmount: string;
  expectedPayments: ExpectedInvoicePayment[];
  feeStroops: bigint;
  nativeReserveStroops: bigint;
}

export interface PaymentAccountSnapshot {
  account: HorizonAccount;
  root: HorizonRoot;
}

function parseLedgerAmount(value: string | undefined, field: string): bigint {
  if (typeof value !== "string") throw new Error(`Horizon returned an invalid ${field}.`);
  try {
    return parseAmountToStroops(value);
  } catch {
    throw new Error(`Horizon returned an invalid ${field}.`);
  }
}

function parseStroopCount(value: string | undefined, field: string): bigint {
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw new Error(`Horizon returned an invalid ${field}.`);
  }
  const result = BigInt(value);
  if (result > (1n << 63n) - 1n) throw new Error(`Horizon returned an invalid ${field}.`);
  return result;
}

function assetIssuer(invoice: InvoicePayload): string | undefined {
  if (invoice.assetCode === "XLM") return undefined;
  return invoice.assetIssuer ??
    (invoice.assetCode === "USDC"
      ? STELLAR_NETWORKS[invoice.network].usdcIssuer
      : STELLAR_NETWORKS[invoice.network].eurcIssuer);
}

function hashToHex(hash: Uint8Array): string {
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function availableBalance(balance: HorizonBalance): bigint {
  return parseLedgerAmount(balance.balance, "asset balance") -
    parseLedgerAmount(balance.selling_liabilities ?? "0", "selling liabilities");
}

function findBalance(
  account: HorizonAccount,
  code: string,
  issuer?: string
): HorizonBalance | undefined {
  return account.balances.find((balance) =>
    code === "XLM"
      ? balance.asset_type === "native"
      : balance.asset_type !== "native" && balance.asset_code === code && balance.asset_issuer === issuer
  );
}

function getRecipients(invoice: InvoicePayload, total: bigint): ExpectedInvoicePayment[] {
  if (!invoice.splits?.length) {
    return [{ destination: invoice.destination, minimumAmount: formatStroops(total, 7) }];
  }
  const { allocations, dustStroops } = computeSplitAllocations(total, invoice.splits);
  return allocations
    .map((allocation, index) => {
      const amount = allocation.amountStroops + (index === 0 ? dustStroops : 0n);
      return { destination: allocation.address, minimumAmount: formatStroops(amount, 7), amount };
    })
    .filter((payment) => payment.amount > 0n)
    .map(({ destination, minimumAmount }) => ({ destination, minimumAmount }));
}

export function buildInvoicePaymentTransaction(
  invoice: InvoicePayload,
  source: string,
  sourceSnapshot: PaymentAccountSnapshot,
  recipientSnapshots: Map<string, PaymentAccountSnapshot>
): PreparedInvoicePayment {
  if (invoice.dueDate && Date.parse(`${invoice.dueDate}T23:59:59.999Z`) < Date.now()) {
    throw new Error("This invoice has expired and can no longer be paid.");
  }
  if (!isValidStellarAccount(source)) throw new Error("Connect a classic Stellar account to pay this invoice.");
  if (!isValidStellarAccount(invoice.destination)) {
    throw new Error("Classic wallet payments require a G-address destination.");
  }
  if (sourceSnapshot.account.account_id !== source) {
    throw new Error("Horizon account data did not match the connected wallet.");
  }

  const total = computeInvoiceTotalStroops(invoice.items);
  if (total <= 0n) throw new Error("Invoice amount must be greater than zero.");
  const recipients = getRecipients(invoice, total);
  const issuer = assetIssuer(invoice);
  const nativeBalance = findBalance(sourceSnapshot.account, "XLM");
  if (!nativeBalance) throw new Error("Connected account has no XLM balance.");

  const nativeAvailable = availableBalance(nativeBalance);
  if (nativeAvailable < 0n) throw new Error("Connected account has negative available XLM balance.");
  const baseReserve = parseStroopCount(sourceSnapshot.root.base_reserve_in_stroops, "base reserve");
  const baseFee = parseStroopCount(sourceSnapshot.root.base_fee_in_stroops, "base fee");
  const subentries = sourceSnapshot.account.subentry_count;
  const sponsoring = sourceSnapshot.account.num_sponsoring ?? 0;
  const sponsored = sourceSnapshot.account.num_sponsored ?? 0;
  if (![subentries, sponsoring, sponsored].every(Number.isSafeInteger) || subentries < 0 || sponsoring < 0 || sponsored < 0) {
    throw new Error("Horizon returned invalid account reserve data.");
  }
  const reserveEntries = Math.max(0, 2 + subentries + sponsoring - sponsored);
  const nativeReserveStroops = baseReserve * BigInt(reserveEntries);
  const feeStroops = baseFee * BigInt(recipients.length);
  const nativePayment = invoice.assetCode === "XLM" ? total : 0n;
  if (nativeAvailable < nativeReserveStroops + feeStroops + nativePayment) {
    throw new Error(
      `Insufficient XLM. The payment needs ${formatStroops(nativePayment + feeStroops + nativeReserveStroops, 7)} XLM including the current account reserve and transaction fee.`
    );
  }

  if (invoice.assetCode !== "XLM") {
    const payerAsset = findBalance(sourceSnapshot.account, invoice.assetCode, issuer);
    if (!payerAsset) {
      throw new Error(`Connected wallet has no ${invoice.assetCode} trustline for the invoice issuer.`);
    }
    if (availableBalance(payerAsset) < total) {
      throw new Error(`Insufficient available ${invoice.assetCode} balance for this invoice.`);
    }
  }

  for (const recipient of recipients) {
    const snapshot = recipientSnapshots.get(recipient.destination);
    if (!snapshot) {
      throw new Error(`Could not load recipient account ${recipient.destination}.`);
    }
    if (invoice.assetCode !== "XLM" && !findBalance(snapshot.account, invoice.assetCode, issuer)) {
      throw new Error(
        `${recipient.destination} does not have a ${invoice.assetCode} trustline for the invoice issuer.`
      );
    }
  }

  const network = STELLAR_NETWORKS[invoice.network];
  const sourceAccount = new Account(source, sourceSnapshot.account.sequence);
  const paymentAsset = invoice.assetCode === "XLM" ? Asset.native() : new Asset(invoice.assetCode, issuer!);
  const transactionBuilder = new TransactionBuilder(sourceAccount, {
    fee: feeStroops.toString(),
    networkPassphrase: network.passphrase,
  });
  for (const recipient of recipients) {
    transactionBuilder.addOperation(
      Operation.payment({
        destination: recipient.destination,
        asset: paymentAsset,
        amount: recipient.minimumAmount,
      })
    );
  }
  if (invoice.memo) transactionBuilder.addMemo(Memo.text(invoice.memo));
  const transaction = transactionBuilder.setTimeout(120).build();

  return {
    network: invoice.network,
    source,
    transactionXdr: transaction.toXDR(),
    transactionHash: hashToHex(transaction.hash()),
    assetCode: invoice.assetCode,
    ...(issuer ? { assetIssuer: issuer } : {}),
    totalAmount: formatStroops(total, 7),
    expectedPayments: recipients,
    feeStroops,
    nativeReserveStroops,
  };
}

async function readJson<T>(response: Response, context: string): Promise<T> {
  if (!response.ok) {
    if (response.status === 404) throw new Error(`${context} is not funded on this Stellar network.`);
    throw new Error(`${context} lookup failed on Horizon (HTTP ${response.status}).`);
  }
  return (await response.json()) as T;
}

async function getAccountSnapshot(
  address: string,
  horizonUrl: string,
  root: HorizonRoot,
  fetchImpl: PaymentFetch
): Promise<PaymentAccountSnapshot> {
  const response = await fetchImpl(`${horizonUrl}/accounts/${encodeURIComponent(address)}`);
  const account = await readJson<HorizonAccount>(response, `Account ${address}`);
  if (account.account_id !== address || !Array.isArray(account.balances)) {
    throw new Error("Horizon returned malformed account data.");
  }
  return { account, root };
}

export async function prepareInvoicePayment(
  invoice: InvoicePayload,
  source: string,
  fetchImpl: PaymentFetch = fetch
): Promise<PreparedInvoicePayment> {
  if (!isValidStellarAccount(source)) throw new Error("Connect a valid Stellar account first.");
  const network = STELLAR_NETWORKS[invoice.network];
  const rootResponse = await fetchImpl(`${network.horizonUrl}/`);
  const root = await readJson<HorizonRoot>(rootResponse, `${network.label} Horizon`);
  const reserve = parseStroopCount(root.base_reserve_in_stroops, "base reserve");
  const fee = parseStroopCount(root.base_fee_in_stroops, "base fee");
  if (reserve <= 0n || fee <= 0n) throw new Error("Horizon returned invalid network fee data.");
  const sourceSnapshot = await getAccountSnapshot(source, network.horizonUrl, root, fetchImpl);
  const recipients = getRecipients(invoice, computeInvoiceTotalStroops(invoice.items));
  const recipientEntries = await Promise.all(
    recipients.map(async ({ destination }) => [
      destination,
      await getAccountSnapshot(destination, network.horizonUrl, root, fetchImpl),
    ] as const)
  );
  return buildInvoicePaymentTransaction(invoice, source, sourceSnapshot, new Map(recipientEntries));
}

export interface PaymentSubmitter {
  submit(transaction: ReturnType<typeof TransactionBuilder.fromXDR>): Promise<{ hash: string }>;
}

export function normalizeHorizonSubmissionError(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const candidate = error as {
      response?: {
        data?: {
          extras?: { result_codes?: { transaction?: string; operations?: string[] } };
          detail?: string;
          title?: string;
        };
      };
      message?: string;
    };
    const codes = candidate.response?.data?.extras?.result_codes;
    if (codes) {
      const details = [codes.transaction, ...(codes.operations ?? [])].filter(Boolean).join(" / ");
      if (details) return `Horizon rejected the transaction (${details}).`;
    }
    if (candidate.response?.data?.detail) return candidate.response.data.detail;
    if (candidate.response?.data?.title) return candidate.response.data.title;
    if (candidate.message) return candidate.message;
  }
  return "Horizon could not submit the signed transaction.";
}

export async function submitSignedInvoicePayment(
  prepared: PreparedInvoicePayment,
  signedXdr: string,
  submitter?: PaymentSubmitter
): Promise<string> {
  const passphrase = STELLAR_NETWORKS[prepared.network].passphrase;
  const signedEnvelope = TransactionBuilder.fromXDR(signedXdr, passphrase);
  if (!("source" in signedEnvelope)) {
    throw new Error("Fee-bump transactions are not supported for this invoice checkout.");
  }
  const signedTransaction = signedEnvelope;
  if (signedTransaction.source !== prepared.source) {
    throw new Error("The wallet returned a transaction for a different source account.");
  }
  if (hashToHex(signedTransaction.hash()) !== prepared.transactionHash) {
    throw new Error("The wallet returned a transaction that differs from the reviewed payment details.");
  }
  const target = submitter ?? {
    submit: (transaction: ReturnType<typeof TransactionBuilder.fromXDR>) =>
      new Horizon.Server(STELLAR_NETWORKS[prepared.network].horizonUrl).submitTransaction(transaction),
  };
  try {
    const response = await target.submit(signedTransaction);
    if (!/^[0-9a-f]{64}$/i.test(response.hash)) {
      throw new Error("Horizon returned an invalid transaction hash.");
    }
    return response.hash;
  } catch (error) {
    throw new Error(normalizeHorizonSubmissionError(error));
  }
}

export function ensurePaymentTotalsConserved(prepared: PreparedInvoicePayment): boolean {
  const total = parseAmountToStroops(prepared.totalAmount);
  return prepared.expectedPayments.reduce(
    (sum, payment) => sum + parseAmountToStroops(payment.minimumAmount),
    0n
  ) === total;
}

export function stroopsToSdkAmount(stroops: bigint): string {
  if (stroops < 0n) throw new Error("Stroop amount cannot be negative.");
  return formatStroops(stroops, 7);
}
