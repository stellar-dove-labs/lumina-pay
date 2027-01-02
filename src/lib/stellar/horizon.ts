import {
  AccountBalance,
  ReceiptVerificationRequest,
  ReceiptVerificationResult,
  STELLAR_NETWORKS,
  StellarNetwork,
} from "./types.js";
import {
  isValidMemoText,
  isValidStellarAccount,
  isValidStellarAddress,
  isValidStellarTxHash,
  parseAmountToStroops,
} from "./validation.js";

export type FetchLike = typeof fetch;

interface HorizonAccountResponse {
  balances?: Array<{
    asset_type: string;
    asset_code?: string;
    asset_issuer?: string;
    balance: string;
  }>;
}

interface HorizonTxResponse {
  successful?: boolean;
  ledger?: number;
  created_at?: string;
  memo_type?: string;
  memo?: string;
}

interface HorizonOperationRecord {
  type?: string;
  from?: string;
  to?: string;
  amount?: string;
  asset_type?: string;
  asset_code?: string;
  asset_issuer?: string;
}

interface HorizonOperationsResponse {
  _embedded?: {
    records?: HorizonOperationRecord[];
  };
}

export async function fetchAccountBalances(
  account: string,
  network: StellarNetwork,
  fetchImpl: FetchLike = fetch
): Promise<AccountBalance[]> {
  if (!isValidStellarAddress(account)) {
    throw new Error(`Invalid Stellar account address: "${account}"`);
  }
  const { horizonUrl } = STELLAR_NETWORKS[network];
  const res = await fetchImpl(`${horizonUrl}/accounts/${account}`);
  if (!res.ok) {
    throw new Error(`Horizon account lookup failed (HTTP ${res.status})`);
  }
  const data = (await res.json()) as HorizonAccountResponse;
  return (data.balances ?? []).map((b) => ({
    assetCode: b.asset_type === "native" ? "XLM" : b.asset_code ?? "UNKNOWN",
    assetIssuer: b.asset_issuer,
    balance: b.balance,
  }));
}

/**
 * Verifies an on-chain Stellar transaction receipt against expected invoice parameters via Horizon.
 */
export async function verifyPaymentReceipt(
  req: ReceiptVerificationRequest,
  fetchImpl: FetchLike = fetch
): Promise<ReceiptVerificationResult> {
  if (req.network !== "testnet" && req.network !== "mainnet") {
    throw new Error("Unsupported Stellar network.");
  }
  const net = STELLAR_NETWORKS[req.network];
  const txHash = req.txHash.trim();
  const explorerUrl = isValidStellarTxHash(txHash)
    ? `${net.explorerBaseUrl}/tx/${txHash}`
    : net.explorerBaseUrl;

  if (!isValidStellarTxHash(txHash)) {
    return {
      verified: false,
      txHash,
      network: req.network,
      explorerUrl,
      reasons: ["Transaction hash must be a 64-character hexadecimal string."],
    };
  }

  if (req.expectedDestination && !isValidStellarAccount(req.expectedDestination)) {
    return {
      verified: false,
      txHash,
      network: req.network,
      explorerUrl,
      reasons: ["Expected destination is not a valid classic Stellar account address."],
    };
  }
  if (req.expectedAssetIssuer && !isValidStellarAccount(req.expectedAssetIssuer)) {
    return {
      verified: false,
      txHash,
      network: req.network,
      explorerUrl,
      reasons: ["Expected asset issuer is not a valid Stellar account address."],
    };
  }
  if (
    req.expectedAssetCode &&
    req.expectedAssetCode !== "XLM" &&
    !req.expectedAssetIssuer
  ) {
    return {
      verified: false,
      txHash,
      network: req.network,
      explorerUrl,
      reasons: ["Issued asset verification requires an exact issuer address."],
    };
  }
  if (req.expectedAssetCode && !/^[A-Z0-9]{1,12}$/.test(req.expectedAssetCode)) {
    return {
      verified: false,
      txHash,
      network: req.network,
      explorerUrl,
      reasons: ["Expected asset code is invalid."],
    };
  }
  if (req.expectedMemo && !isValidMemoText(req.expectedMemo)) {
    return {
      verified: false,
      txHash,
      network: req.network,
      explorerUrl,
      reasons: ["Expected memo is not a valid Stellar MEMO_TEXT value."],
    };
  }

  let expectedMinimum: bigint | null = null;
  try {
    expectedMinimum = req.expectedMinAmount ? parseAmountToStroops(req.expectedMinAmount) : null;
    for (const payment of req.expectedPayments ?? []) {
      if (
        typeof payment !== "object" ||
        payment === null ||
        typeof payment.destination !== "string" ||
        typeof payment.minimumAmount !== "string"
      ) {
        throw new Error("payment");
      }
      if (!isValidStellarAccount(payment.destination)) throw new Error("destination");
      if (parseAmountToStroops(payment.minimumAmount) <= 0n) throw new Error("amount");
    }
  } catch {
    return {
      verified: false,
      txHash,
      network: req.network,
      explorerUrl,
      reasons: ["Expected payment amount or destination is invalid."],
    };
  }
  if (req.expectedPayments && (req.expectedPayments.length < 1 || req.expectedPayments.length > 10)) {
    return {
      verified: false,
      txHash,
      network: req.network,
      explorerUrl,
      reasons: ["Expected payment list must contain between 1 and 10 recipients."],
    };
  }
  if (
    req.expectedPayments &&
    new Set(req.expectedPayments.map((payment) => payment.destination)).size !== req.expectedPayments.length
  ) {
    return {
      verified: false,
      txHash,
      network: req.network,
      explorerUrl,
      reasons: ["Expected payment list contains duplicate destinations."],
    };
  }

  const txRes = await fetchImpl(`${net.horizonUrl}/transactions/${txHash}`);
  if (!txRes.ok) {
    return {
      verified: false,
      txHash,
      network: req.network,
      explorerUrl,
      reasons: [`Transaction not found on ${net.label} Horizon (HTTP ${txRes.status}).`],
    };
  }

  const tx = (await txRes.json()) as HorizonTxResponse;
  const reasons: string[] = [];

  if (tx.successful !== true) {
    reasons.push("Transaction failed on ledger (`successful: false`).");
  }

  if (req.expectedMemo) {
    if (tx.memo_type !== undefined && tx.memo_type !== "text") {
      reasons.push(
        `Memo type mismatch: expected "text", found "${tx.memo_type}".`
      );
    } else if (tx.memo !== req.expectedMemo) {
      reasons.push(
        `Memo mismatch: expected "${req.expectedMemo}", found "${tx.memo ?? "(none)"}".`
      );
    }
  }

  const opsRes = await fetchImpl(`${net.horizonUrl}/transactions/${txHash}/operations?limit=200`);
  if (!opsRes.ok) {
    return {
      verified: false,
      txHash,
      network: req.network,
      ledger: tx.ledger,
      createdAt: tx.created_at,
      memo: tx.memo,
      explorerUrl,
      reasons: [...reasons, `Failed to load transaction operations (HTTP ${opsRes.status}).`],
    };
  }

  const opsData = (await opsRes.json()) as HorizonOperationsResponse;
  const paymentOps = (opsData._embedded?.records ?? []).filter(
    (op) =>
      op.type === "payment" ||
      op.type === "path_payment_strict_receive" ||
      op.type === "path_payment_strict_send"
  );

  if (paymentOps.length === 0) {
    reasons.push("No payment operation found inside transaction.");
  }

  const matchedPayments: NonNullable<ReceiptVerificationResult["matchedPayments"]> = [];

  for (const op of paymentOps) {
    const assetCode = op.asset_type === "native" ? "XLM" : op.asset_code ?? "UNKNOWN";
    const destOk = !req.expectedDestination || op.to === req.expectedDestination;
    const assetOk = !req.expectedAssetCode || assetCode === req.expectedAssetCode;
    const issuerOk = !req.expectedAssetIssuer || op.asset_issuer === req.expectedAssetIssuer;
    let amtStroops: bigint;
    try {
      amtStroops = op.amount ? parseAmountToStroops(op.amount) : 0n;
    } catch {
      continue;
    }
    const amountOk = expectedMinimum === null || amtStroops >= expectedMinimum;

    if (destOk && assetOk && issuerOk && amountOk) {
      matchedPayments.push({
        from: op.from ?? "",
        to: op.to ?? "",
        assetCode,
        assetIssuer: op.asset_issuer,
        amount: op.amount ?? "0",
      });
    }
  }

  let expectedSplitsMatched = true;
  if (req.expectedPayments?.length) {
    const used = new Set<number>();
    const splitMatches: typeof matchedPayments = [];
    for (const expected of req.expectedPayments) {
      const min = parseAmountToStroops(expected.minimumAmount);
      const opIndex = paymentOps.findIndex((op, index) => {
        if (used.has(index) || op.to !== expected.destination) return false;
        const code = op.asset_type === "native" ? "XLM" : op.asset_code ?? "UNKNOWN";
        if (req.expectedAssetCode && code !== req.expectedAssetCode) return false;
        if (req.expectedAssetIssuer && op.asset_issuer !== req.expectedAssetIssuer) return false;
        try {
          return op.amount !== undefined && parseAmountToStroops(op.amount) >= min;
        } catch {
          return false;
        }
      });
      if (opIndex < 0) {
        expectedSplitsMatched = false;
        break;
      }
      used.add(opIndex);
      const op = paymentOps[opIndex]!;
      splitMatches.push({
        from: op.from ?? "",
        to: op.to ?? "",
        assetCode: op.asset_type === "native" ? "XLM" : op.asset_code ?? "UNKNOWN",
        assetIssuer: op.asset_issuer,
        amount: op.amount ?? "0",
      });
    }
    if (expectedSplitsMatched) matchedPayments.splice(0, matchedPayments.length, ...splitMatches);
  }

  if (req.expectedPayments?.length && !expectedSplitsMatched) {
    reasons.push("One or more split recipients did not receive the expected asset and amount.");
  } else if (paymentOps.length > 0 && matchedPayments.length === 0) {
    reasons.push(
      "No payment operation matched the expected destination, asset identity, and minimum amount."
    );
  }

  const matchedPayment = matchedPayments[0];

  return {
    verified: reasons.length === 0 && matchedPayments.length > 0 && expectedSplitsMatched,
    txHash,
    network: req.network,
    ledger: tx.ledger,
    createdAt: tx.created_at,
    memo: tx.memo,
    matchedPayment,
    matchedPayments,
    explorerUrl,
    reasons,
  };
}
