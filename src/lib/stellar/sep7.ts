import { InvoicePayload, STELLAR_NETWORKS } from "./types.js";
import {
  computeInvoiceTotalStroops,
  formatStroops,
  isValidStellarAddress,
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
  if (!isValidStellarAddress(params.destination)) {
    throw new Error(`Invalid SEP-7 destination address: "${params.destination}"`);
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
    memo: invoice.memo ?? invoice.id.slice(0, 28),
    memoType: "MEMO_TEXT",
    msg: `${invoice.issuerName}: ${invoice.title}`,
    networkPassphrase: invoice.network === "testnet" ? net.passphrase : undefined,
  });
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
  if (!isValidStellarAddress(invoice.destination)) {
    throw new Error("Invoice destination must be a valid Stellar address");
  }
  if (!invoice.items || invoice.items.length === 0) {
    throw new Error("Invoice must contain at least one line item");
  }
  return toBase64Url(JSON.stringify(invoice));
}

/**
 * Decodes and strictly validates a stateless `/pay/<payload>` invoice link.
 */
export function decodeInvoicePayload(encoded: string): InvoicePayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fromBase64Url(encoded));
  } catch {
    throw new Error("Malformed payment link payload");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Invalid payment link object");
  }

  const inv = parsed as Partial<InvoicePayload>;
  if (inv.version !== 1) {
    throw new Error("Unsupported invoice payload version");
  }
  if (!inv.destination || !isValidStellarAddress(inv.destination)) {
    throw new Error("Invalid destination address in payment link");
  }
  if (inv.network !== "testnet" && inv.network !== "mainnet") {
    throw new Error("Invalid Stellar network in payment link");
  }
  if (!Array.isArray(inv.items) || inv.items.length === 0) {
    throw new Error("Payment link contains no invoice items");
  }
  // Verify all line-item math is valid before returning
  computeInvoiceTotalStroops(inv.items);

  return inv as InvoicePayload;
}
