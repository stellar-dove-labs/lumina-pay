"use client";

import { useState } from "react";

import { prepareInvoicePayment, submitSignedInvoicePayment, type PreparedInvoicePayment } from "@/lib/stellar/payments";
import type { InvoicePayload, ReceiptVerificationResult } from "@/lib/stellar/types";
import { STELLAR_NETWORKS } from "@/lib/stellar/types";
import { ensurePaymentTotalsConserved } from "@/lib/stellar/payments";
import {
  connectWallet,
  disconnectWallet,
  signWalletTransaction,
  type WalletSession,
} from "@/lib/stellar/wallet";
import { formatStroops } from "@/lib/stellar/validation";

type CheckoutStage = "idle" | "checking" | "ready" | "signing" | "submitting" | "verifying" | "paid" | "failed";

interface InvoiceCheckoutProps {
  invoice: InvoicePayload;
  formattedTotal: string;
  expired?: boolean;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function InvoiceCheckout({ invoice, formattedTotal, expired = false }: InvoiceCheckoutProps) {
  const [wallet, setWallet] = useState<WalletSession | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [stage, setStage] = useState<CheckoutStage>("idle");
  const [prepared, setPrepared] = useState<PreparedInvoicePayment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [verification, setVerification] = useState<ReceiptVerificationResult | null>(null);
  const network = STELLAR_NETWORKS[invoice.network];
  const disabledByNetwork = Boolean(wallet && wallet.networkPassphrase !== network.passphrase);

  async function handleConnect() {
    setWalletBusy(true);
    setError(null);
    try {
      const connected = await connectWallet(invoice.network);
      setWallet(connected);
      setPrepared(null);
      setStage("idle");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not connect to the selected wallet.");
    } finally {
      setWalletBusy(false);
    }
  }

  async function handleDisconnect() {
    setWalletBusy(true);
    setError(null);
    try {
      if (wallet) await disconnectWallet(wallet.adapterId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not disconnect the wallet.");
    } finally {
      setWallet(null);
      setPrepared(null);
      setStage("idle");
      setWalletBusy(false);
    }
  }

  async function reviewPayment() {
    if (!wallet) {
      setError("Connect a Stellar wallet to check the payment first.");
      return;
    }
    if (disabledByNetwork) {
      setError("The connected wallet is on a different Stellar network. Switch it and reconnect before payment.");
      return;
    }
    setError(null);
    setVerification(null);
    setTxHash(null);
    setStage("checking");
    try {
      const result = await prepareInvoicePayment(invoice, wallet.address);
      if (!ensurePaymentTotalsConserved(result)) {
        throw new Error("The split payment amounts do not add up to the invoice total.");
      }
      setPrepared(result);
      setStage("ready");
    } catch (cause) {
      setPrepared(null);
      setError(cause instanceof Error ? cause.message : "Could not prepare this payment.");
      setStage("failed");
    }
  }

  async function verifySubmittedPayment(hash: string, payment: PreparedInvoicePayment) {
    const params = new URLSearchParams({
      txHash: hash,
      network: payment.network,
      expectedAssetCode: payment.assetCode,
      expectedMinAmount: payment.totalAmount,
      expectedPayments: JSON.stringify(payment.expectedPayments),
    });
    if (payment.assetIssuer) params.set("expectedAssetIssuer", payment.assetIssuer);
    if (invoice.memo) params.set("expectedMemo", invoice.memo);

    let lastResult: ReceiptVerificationResult | null = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await fetch(`/api/verify?${params.toString()}`);
      const body = (await response.json()) as ReceiptVerificationResult & { error?: string };
      if (!response.ok) throw new Error(body.error || `Receipt verification failed (HTTP ${response.status}).`);
      lastResult = body;
      setVerification(body);
      if (body.verified) {
        setStage("paid");
        return;
      }
      if (attempt < 4) await wait(1_500);
    }
    setStage("verifying");
    if (lastResult?.reasons.length) {
      setError("The transaction was submitted. Horizon has not verified the receipt yet; check again shortly.");
    }
  }

  async function submitPayment() {
    if (!wallet || !prepared) return;
    setError(null);
    setStage("signing");
    try {
      const signedXdr = await signWalletTransaction(prepared.transactionXdr, wallet);
      setStage("submitting");
      const submittedHash = await submitSignedInvoicePayment(prepared, signedXdr);
      setTxHash(submittedHash);
      setStage("verifying");
      await verifySubmittedPayment(submittedHash, prepared);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not submit the payment.");
      setStage("failed");
    }
  }

  async function checkStatusAgain() {
    if (!txHash || !prepared) return;
    setError(null);
    setStage("verifying");
    try {
      await verifySubmittedPayment(txHash, prepared);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not verify the transaction.");
      setStage("verifying");
    }
  }

  const busy = ["checking", "signing", "submitting", "verifying"].includes(stage);

  return (
    <section className="checkout-panel" aria-labelledby="wallet-payment-title">
      <div className="checkout-heading">
        <div>
          <p className="eyebrow">Secure Stellar checkout</p>
          <h2 id="wallet-payment-title">Pay {formattedTotal} {invoice.assetCode}</h2>
        </div>
        <span className="network-badge">{network.label}</span>
      </div>

      {wallet ? (
        <div className="wallet-session">
          <span className="wallet-dot" aria-hidden="true" />
          <div className="wallet-session-copy">
            <strong>{wallet.provider}</strong>
            <span className="mono">{wallet.address}</span>
          </div>
          <button className="btn btn-secondary btn-small" type="button" onClick={handleDisconnect} disabled={walletBusy || busy}>
            Disconnect
          </button>
        </div>
      ) : (
        <p className="checkout-copy">Connect a wallet to check the network, trustline, available balance, and fee before signing.</p>
      )}

      {disabledByNetwork && (
        <p className="notice notice-danger" role="alert">
          The wallet network does not match this invoice. Disconnect and reconnect after switching to {network.label}.
        </p>
      )}

      {expired && <p className="notice notice-danger" role="alert">This invoice expired on {invoice.dueDate}. Payment is disabled.</p>}

      {expired ? null : !wallet ? (
        <button className="btn checkout-action" type="button" onClick={handleConnect} disabled={walletBusy}>
          {walletBusy ? "Opening wallet…" : "Connect wallet"}
        </button>
      ) : !prepared ? (
        <button className="btn checkout-action" type="button" onClick={reviewPayment} disabled={busy || disabledByNetwork}>
          {stage === "checking" ? "Checking account and trustlines…" : "Check balance & review payment"}
        </button>
      ) : (
        <>
          <div className="payment-review" aria-live="polite">
            <h3>Review payment</h3>
            <dl>
              <div><dt>Network</dt><dd>{network.label}</dd></div>
              <div><dt>Asset</dt><dd>{prepared.assetCode}{prepared.assetIssuer ? ` · ${prepared.assetIssuer}` : ""}</dd></div>
              <div><dt>Amount</dt><dd>{prepared.totalAmount} {prepared.assetCode}</dd></div>
              <div><dt>Estimated network fee</dt><dd>{prepared.feeStroops.toString()} stroops ({formatStroops(prepared.feeStroops, 7)} XLM)</dd></div>
              <div><dt>XLM reserve retained</dt><dd>{prepared.nativeReserveStroops.toString()} stroops</dd></div>
              <div><dt>Memo</dt><dd>{invoice.memo || "None"}</dd></div>
            </dl>
            <div className="payment-recipients">
              <strong>{prepared.expectedPayments.length === 1 ? "Recipient" : "Split recipients"}</strong>
              {prepared.expectedPayments.map((payment) => (
                <div className="recipient-row" key={payment.destination}>
                  <span className="mono">{payment.destination}</span>
                  <strong>{payment.minimumAmount} {prepared.assetCode}</strong>
                </div>
              ))}
            </div>
          </div>
          <button className="btn checkout-action" type="button" onClick={submitPayment} disabled={busy || disabledByNetwork}>
            {stage === "signing" ? "Waiting for wallet approval…" : stage === "submitting" ? "Submitting to Stellar…" : "Sign and pay"}
          </button>
        </>
      )}

      {stage === "paid" && txHash && (
        <div className="notice notice-success" role="status" aria-live="polite">
          <strong>Payment verified on {network.label}.</strong>
          <a href={`${network.explorerBaseUrl}/tx/${txHash}`} target="_blank" rel="noreferrer">View transaction on Stellar Expert →</a>
          <code className="mono">{txHash}</code>
        </div>
      )}
      {stage === "verifying" && txHash && (
        <div className="notice notice-warning" role="status" aria-live="polite">
          <strong>Transaction submitted; receipt verification is pending.</strong>
          <button className="link-button" type="button" onClick={checkStatusAgain} disabled={busy}>Check receipt again</button>
          <a href={`${network.explorerBaseUrl}/tx/${txHash}`} target="_blank" rel="noreferrer">View transaction on Stellar Expert →</a>
          <code className="mono">{txHash}</code>
        </div>
      )}
      {error && <p className="notice notice-danger" role="alert">{error}</p>}
      {verification && !verification.verified && verification.reasons.length > 0 && stage === "failed" && (
        <ul className="validation-list" aria-live="polite">
          {verification.reasons.map((reason, index) => <li key={`${index}-${reason}`}>{reason}</li>)}
        </ul>
      )}
    </section>
  );
}
