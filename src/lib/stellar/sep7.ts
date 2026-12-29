import { InvoicePayload, STELLAR_NETWORKS } from "./types.js";
import {
  computeInvoiceTotalStroops,
  computeSplitAllocations,
  formatStroops,
  isValidMemoText,
  isValidStellarAccount,
  parseAmountToStroops,
} from "./validation.js";

export interface Sep7PayParams {
  destination: string;
  amount?: string;
  assetCode?: string;
  assetIssuer?: string;
  memo?: string;
  memoType?: "MEMO_TEXT" | "MEMO_ID" | "MEMO_HASH";
  msg?: string;
  networkPassphrase?: string;
}

/**
 * Builds a SEP-7 `web+stellar:pay?...` deep link URI for compatible Stellar wallets.
 */
export function buildSep7PayUri(params: Sep7PayParams): string {
  if (!isValidStellarAccount(params.destination)) {
    throw new Error(`Invalid SEP-7 destination address: "${params.destination}"`);
  }
  if (params.amount !== undefined && parseAmountToStroops(params.amount) <= 0n) {
    throw new Error("SEP-7 payment amount must be greater than zero.");
  }
  if (params.assetCode && !/^[A-Z0-9]{1,12}$/.test(params.assetCode)) {
    throw new Error("Invalid SEP-7 asset code.");
  }
  if (params.assetCode && params.assetCode !== "XLM" && !params.assetIssuer) {
    throw new Error("SEP-7 issued asset payments require the exact asset issuer address.");
  }
  if (params.assetCode && params.assetCode !== "XLM" && params.assetIssuer && !isValidStellarAccount(params.assetIssuer)) {
    throw new Error("Invalid SEP-7 asset issuer address.");
  }
  if (params.memo && !isValidMemoText(params.memo)) {
    throw new Error("SEP-7 text memo must be at most 28 UTF-8 bytes and contain no control characters.");
  }

  const sp = new URLSearchParams();
  sp.set("destination", params.destination.trim());
  if (params.amount) sp.set("amount", params.amount);
  if (params.assetCode && params.assetCode !== "XLM") {
    sp.set("asset_code", params.assetCode);
    if (params.assetIssuer) sp.set("asset_issuer", params.assetIssuer);
  }
  if (params.memo) {
    sp.set("memo", params.memo);
    sp.set("memo_type", params.memoType ?? "MEMO_TEXT");
  }
  if (params.msg) {
    sp.set("msg", params.msg.slice(0, 300));
  }
  if (params.networkPassphrase) {
    sp.set("network_passphrase", params.networkPassphrase);
  }
  return `web+stellar:pay?${sp.toString()}`;
}

export function buildInvoiceSep7Uri(invoice: InvoicePayload): string {
  if (invoice.splits?.length) {
    throw new Error("SEP-7 links do not support multi-recipient payment splits. Use wallet checkout.");
  }
  const net = STELLAR_NETWORKS[invoice.network];
  const totalStroops = computeInvoiceTotalStroops(invoice.items);
  const issuer =
    invoice.assetCode === "USDC"
      ? invoice.assetIssuer ?? net.usdcIssuer
      : invoice.assetCode === "EURC"
        ? invoice.assetIssuer ?? net.eurcIssuer
        : undefined;

  return buildSep7PayUri({
    destination: invoice.destination,
    amount: formatStroops(totalStroops, 2),
    assetCode: invoice.assetCode,
    assetIssuer: issuer,
    memo: invoice.memo,
    memoType: "MEMO_TEXT",
    msg: `${invoice.issuerName}: ${invoice.title}`,
    networkPassphrase: net.passphrase,
  });
}

const MAX_ENCODED_PAYLOAD_LENGTH = 16 * 1024;
const INVOICE_KEYS = new Set([
  "version",
  "id",
  "title",
  "issuerName",
  "network",
  "destination",
  "assetCode",
  "assetIssuer",
  "memo",
  "dueDate",
  "items",
  "splits",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string") throw new Error(`Invoice ${field} must be text.`);
  const result = value.trim();
  if (!result || result.length > maxLength || /[\u0000-\u001f\u007f]/u.test(result)) {
    throw new Error(`Invoice ${field} must be non-empty, at most ${maxLength} characters, and contain no control characters.`);
  }
  return result;
}

/** Strictly validates untrusted invoice data before it is encoded or shown in checkout. */
export function validateInvoicePayload(value: unknown): InvoicePayload {
  if (!isRecord(value)) throw new Error("Invalid payment link object.");
  if (Object.keys(value).some((key) => !INVOICE_KEYS.has(key))) {
    throw new Error("Payment link contains unsupported invoice fields.");
  }
  if (value.version !== 1) throw new Error("Unsupported invoice payload version.");

  const id = readText(value.id, "id", 64);
  const title = readText(value.title, "title", 120);
  const issuerName = readText(value.issuerName, "issuer name", 100);
  const network = value.network;
  if (network !== "testnet" && network !== "mainnet") {
    throw new Error("Invalid Stellar network in payment link.");
  }
  if (typeof value.destination !== "string" || !isValidStellarAccount(value.destination)) {
    throw new Error("Invoice destination must be a valid classic Stellar account address.");
  }
  const destination = value.destination.trim();
  if (value.assetCode !== "XLM" && value.assetCode !== "USDC" && value.assetCode !== "EURC") {
    throw new Error("Invoice asset must be XLM, USDC, or EURC.");
  }
  const assetCode = value.assetCode;
  let assetIssuer: string | undefined;
  if (value.assetIssuer !== undefined) {
    if (assetCode === "XLM" || typeof value.assetIssuer !== "string" || !isValidStellarAccount(value.assetIssuer)) {
      throw new Error("Invoice asset issuer must be a valid Stellar account for an issued asset.");
    }
    assetIssuer = value.assetIssuer.trim();
  }

  let memo: string | undefined;
  if (value.memo !== undefined) {
    if (typeof value.memo !== "string" || !isValidMemoText(value.memo)) {
      throw new Error("Invoice memo must be at most 28 UTF-8 bytes and contain no control characters.");
    }
    memo = value.memo;
  }

  let dueDate: string | undefined;
  if (value.dueDate !== undefined) {
    const dueDateValue = typeof value.dueDate === "string" ? value.dueDate : "";
    const parsedDueDate = new Date(`${dueDateValue}T00:00:00Z`);
    if (
      typeof value.dueDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value.dueDate) ||
      Number.isNaN(parsedDueDate.getTime()) ||
      parsedDueDate.toISOString().slice(0, 10) !== value.dueDate
    ) {
      throw new Error("Invoice due date must use YYYY-MM-DD format.");
    }
    dueDate = value.dueDate;
  }

  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > 50) {
    throw new Error("Payment link must contain between 1 and 50 line items.");
  }
  const items = value.items.map((item, index) => {
    if (!isRecord(item) || Object.keys(item).some((key) => !["description", "quantity", "unitPrice"].includes(key))) {
      throw new Error(`Invoice line item ${index + 1} has unsupported fields.`);
    }
    const description = readText(item.description, `line item ${index + 1} description`, 120);
    if (!Number.isSafeInteger(item.quantity) || Number(item.quantity) < 1 || Number(item.quantity) > 1_000_000) {
      throw new Error(`Invoice line item ${index + 1} quantity must be an integer from 1 to 1,000,000.`);
    }
    if (typeof item.unitPrice !== "string" || parseAmountToStroops(item.unitPrice) <= 0n) {
      throw new Error(`Invoice line item ${index + 1} unit price must be greater than zero.`);
    }
    return { description, quantity: Number(item.quantity), unitPrice: item.unitPrice.trim() };
  });

  let splits: InvoicePayload["splits"];
  if (value.splits !== undefined) {
    if (!Array.isArray(value.splits) || value.splits.length < 1 || value.splits.length > 10) {
      throw new Error("Invoice splits must contain between 1 and 10 recipients.");
    }
    splits = value.splits.map((split, index) => {
      if (!isRecord(split) || Object.keys(split).some((key) => !["label", "address", "shareBps"].includes(key))) {
        throw new Error(`Invoice split ${index + 1} has unsupported fields.`);
      }
      const label = readText(split.label, `split ${index + 1} label`, 60);
      if (typeof split.address !== "string" || !isValidStellarAccount(split.address)) {
        throw new Error(`Invoice split ${index + 1} must use a classic Stellar account address.`);
      }
      if (!Number.isInteger(split.shareBps) || Number(split.shareBps) < 1 || Number(split.shareBps) > 10_000) {
        throw new Error(`Invoice split ${index + 1} share must be between 1 and 10,000 basis points.`);
      }
      return { label, address: split.address.trim(), shareBps: Number(split.shareBps) };
    });
  }

  const invoice: InvoicePayload = {
    version: 1,
    id,
    title,
    issuerName,
    network,
    destination,
    assetCode,
    ...(assetIssuer ? { assetIssuer } : {}),
    ...(memo !== undefined ? { memo } : {}),
    ...(dueDate ? { dueDate } : {}),
    items,
    ...(splits ? { splits } : {}),
  };
  const total = computeInvoiceTotalStroops(items);
  if (splits) computeSplitAllocations(total, splits);
  return invoice;
}

function toBase64Url(str: string): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(str, "utf8").toString("base64url");
  }
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function fromBase64Url(encoded: string): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(encoded, "base64url").toString("utf8");
  }
  const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Encodes an invoice into a stateless URL-safe payload for `/pay/<payload>` links.
 */
export function encodeInvoicePayload(invoice: InvoicePayload): string {
  const validated = validateInvoicePayload(invoice);
  const encoded = toBase64Url(JSON.stringify(validated));
  if (encoded.length > MAX_ENCODED_PAYLOAD_LENGTH) {
    throw new Error("Invoice payment link exceeds the 16 KiB payload limit.");
  }
  return encoded;
}

/**
 * Decodes and strictly validates a stateless `/pay/<payload>` invoice link.
 */
export function decodeInvoicePayload(encoded: string): InvoicePayload {
  if (
    typeof encoded !== "string" ||
    encoded.length < 1 ||
    encoded.length > MAX_ENCODED_PAYLOAD_LENGTH ||
    !/^[A-Za-z0-9_-]+$/.test(encoded) ||
    encoded.length % 4 === 1
  ) {
    throw new Error("Malformed payment link payload.");
  }
  let parsed: unknown;
  try {
    const json = fromBase64Url(encoded);
    if (toBase64Url(json) !== encoded) throw new Error("non-canonical base64url");
    parsed = JSON.parse(json);
  } catch {
    throw new Error("Malformed payment link payload");
  }

  return validateInvoicePayload(parsed);
}
