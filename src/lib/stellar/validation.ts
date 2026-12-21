import { InvoiceLineItem, SplitAllocation, SplitRecipient } from "./types.js";

export const STROOPS_PER_UNIT = 10_000_000n;
export const BPS_DENOMINATOR = 10_000;

const STELLAR_G_KEY_RE = /^G[A-Z2-7]{55}$/;
const STELLAR_C_KEY_RE = /^C[A-Z2-7]{55}$/;
const TX_HASH_RE = /^[0-9a-fA-F]{64}$/;

export function isValidStellarAddress(value: string): boolean {
  const trimmed = value.trim();
  return STELLAR_G_KEY_RE.test(trimmed) || STELLAR_C_KEY_RE.test(trimmed);
}

export function isValidStellarTxHash(value: string): boolean {
  return TX_HASH_RE.test(value.trim());
}

/**
 * Parses a positive decimal currency string (up to 7 fractional digits) into exact bigint stroops.
 */
export function parseAmountToStroops(raw: string): bigint {
  const trimmed = raw.trim();
  if (!/^\d+(\.\d{1,7})?$/.test(trimmed)) {
    throw new Error(
      `Invalid Stellar amount "${raw}": expected non-negative decimal with at most 7 decimal places`
    );
  }
  const [wholePart, fracPart = ""] = trimmed.split(".");
  const paddedFrac = fracPart.padEnd(7, "0");
  return BigInt(wholePart!) * STROOPS_PER_UNIT + BigInt(paddedFrac);
}

/**
 * Formats bigint stroops into a clean decimal string (trimming trailing zeros beyond `minDecimals`).
 */
export function formatStroops(stroops: bigint, minDecimals = 2): string {
  const negative = stroops < 0n;
  const abs = negative ? -stroops : stroops;
  const whole = abs / STROOPS_PER_UNIT;
  const fracRaw = (abs % STROOPS_PER_UNIT).toString().padStart(7, "0");
  let trimmed = fracRaw.replace(/0+$/, "");
  if (trimmed.length < minDecimals) {
    trimmed = trimmed.padEnd(minDecimals, "0");
  }
  const prefix = negative ? "-" : "";
  return trimmed.length > 0 ? `${prefix}${whole}.${trimmed}` : `${prefix}${whole}`;
}

/**
 * Computes exact total stroops across itemized invoice line items using bigint math.
 */
export function computeInvoiceTotalStroops(items: InvoiceLineItem[]): bigint {
  let total = 0n;
  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new Error(`Invalid quantity (${item.quantity}) for "${item.description}"`);
    }
    const unitStroops = parseAmountToStroops(item.unitPrice);
    total += unitStroops * BigInt(item.quantity);
  }
  return total;
}

/**
 * Validates basis-point split recipients (sum == 10,000 bps, unique valid addresses, positive shares)
 * and computes floor-allocated stroops + retained dust stroops.
 */
export function computeSplitAllocations(
  totalStroops: bigint,
  splits: SplitRecipient[]
): { allocations: SplitAllocation[]; dustStroops: bigint } {
  if (splits.length === 0) {
    return { allocations: [], dustStroops: 0n };
  }

  let totalBps = 0;
  const seen = new Set<string>();
  for (const r of splits) {
    if (!isValidStellarAddress(r.address)) {
      throw new Error(`Invalid Stellar recipient address: "${r.address}"`);
    }
    if (!Number.isInteger(r.shareBps) || r.shareBps <= 0) {
      throw new Error(`Recipient "${r.label}" must have a positive integer shareBps`);
    }
    if (seen.has(r.address)) {
      throw new Error(`Duplicate split recipient address: "${r.address}"`);
    }
    seen.add(r.address);
    totalBps += r.shareBps;
  }

  if (totalBps !== BPS_DENOMINATOR) {
    throw new Error(
      `Split recipient shares must total ${BPS_DENOMINATOR} bps (100%), got ${totalBps}`
    );
  }

  let distributed = 0n;
  const allocations: SplitAllocation[] = splits.map((r) => {
    const share = (totalStroops * BigInt(r.shareBps)) / BigInt(BPS_DENOMINATOR);
    distributed += share;
    return {
      label: r.label,
      address: r.address,
      shareBps: r.shareBps,
      amountStroops: share,
      amountFormatted: formatStroops(share),
    };
  });

  return {
    allocations,
    dustStroops: totalStroops - distributed,
  };
}
