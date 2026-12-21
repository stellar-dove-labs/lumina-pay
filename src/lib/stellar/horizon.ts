import {
  AccountBalance,
  ReceiptVerificationRequest,
  ReceiptVerificationResult,
  STELLAR_NETWORKS,
  StellarNetwork,
} from "./types.js";
import {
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
  const net = STELLAR_NETWORKS[req.network];
  const txHash = req.txHash.trim();
  const explorerUrl = `${net.explorerBaseUrl}/tx/${txHash}`;

  if (!isValidStellarTxHash(txHash)) {
    return {
      verified: false,
      txHash,
      network: req.network,
      explorerUrl,
      reasons: ["Transaction hash must be a 64-character hexadecimal string."],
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

  if (!tx.successful) {
    reasons.push("Transaction failed on ledger (`successful: false`).");
  }

  if (req.expectedMemo && tx.memo !== req.expectedMemo) {
    reasons.push(
      `Memo mismatch: expected "${req.expectedMemo}", found "${tx.memo ?? "(none)"}".`
    );
  }

  const opsRes = await fetchImpl(`${net.horizonUrl}/transactions/${txHash}/operations?limit=50`);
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

  let matchedPayment: ReceiptVerificationResult["matchedPayment"];
  const minStroops = req.expectedMinAmount
    ? parseAmountToStroops(req.expectedMinAmount)
    : null;

  for (const op of paymentOps) {
    const assetCode = op.asset_type === "native" ? "XLM" : op.asset_code ?? "UNKNOWN";
    const destOk = !req.expectedDestination || op.to === req.expectedDestination;
    const assetOk = !req.expectedAssetCode || assetCode === req.expectedAssetCode;
    const amtStroops = op.amount ? parseAmountToStroops(op.amount) : 0n;
    const amountOk = minStroops === null || amtStroops >= minStroops;

    if (destOk && assetOk && amountOk) {
      matchedPayment = {
        from: op.from ?? "",
        to: op.to ?? "",
        assetCode,
        assetIssuer: op.asset_issuer,
        amount: op.amount ?? "0",
      };
      break;
    }
  }

  if (paymentOps.length > 0 && !matchedPayment) {
    reasons.push(
      "No payment operation matched the expected destination, asset code, and minimum amount."
    );
  }

  return {
    verified: reasons.length === 0 && Boolean(matchedPayment),
    txHash,
    network: req.network,
    ledger: tx.ledger,
    createdAt: tx.created_at,
    memo: tx.memo,
    matchedPayment,
    explorerUrl,
    reasons,
  };
}
