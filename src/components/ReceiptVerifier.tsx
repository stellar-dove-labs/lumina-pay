"use client";

import { useState } from "react";
import type { ReceiptVerificationResult, StellarNetwork } from "@/lib/stellar/types";

interface ReceiptVerifierProps {
  defaultNetwork: StellarNetwork;
  expectedDestination?: string;
  expectedAssetCode?: string;
  expectedMinAmount?: string;
  expectedMemo?: string;
}

export function ReceiptVerifier({
  defaultNetwork,
  expectedDestination,
  expectedAssetCode,
  expectedMinAmount,
  expectedMemo,
}: ReceiptVerifierProps) {
  const [txHash, setTxHash] = useState("");
  const [network, setNetwork] = useState<StellarNetwork>(defaultNetwork);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ReceiptVerificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const sp = new URLSearchParams({ txHash: txHash.trim(), network });
      if (expectedDestination) sp.set("expectedDestination", expectedDestination);
      if (expectedAssetCode) sp.set("expectedAssetCode", expectedAssetCode);
      if (expectedMinAmount) sp.set("expectedMinAmount", expectedMinAmount);
      if (expectedMemo) sp.set("expectedMemo", expectedMemo);

      const res = await fetch(`/api/verify?${sp.toString()}`);
      const data = (await res.json()) as ReceiptVerificationResult & { error?: string };
      if (!res.ok && data.error) {
        throw new Error(data.error);
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <form onSubmit={handleVerify}>
        <div className="field">
          <label htmlFor="txHash">Stellar Transaction Hash (64 hex chars)</label>
          <input
            id="txHash"
            className="mono"
            placeholder="e.g. 9b57a64062ab6ab3299a1b20f27f02fccd97ee78bc046911b05841e8493e043d"
            value={txHash}
            onChange={(e) => setTxHash(e.target.value)}
            required
          />
        </div>
        <div className="row" style={{ marginBottom: 14 }}>
          <select
            aria-label="Verification network"
            value={network}
            onChange={(e) => setNetwork(e.target.value as StellarNetwork)}
            style={{ maxWidth: 200 }}
          >
            <option value="testnet">Stellar Testnet</option>
            <option value="mainnet">Stellar Mainnet</option>
          </select>
          <button className="btn" type="submit" disabled={loading}>
            {loading ? "Verifying on Horizon..." : "Verify Settlement"}
          </button>
        </div>
      </form>

      {error && <p style={{ color: "var(--danger)", fontSize: "0.88rem" }}>{error}</p>}

      {result && (
        <div className="code-box">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
            <span className={`pill ${result.verified ? "pill-ok" : "pill-err"}`}>
              {result.verified ? "Verified On-Chain" : "Not Verified"}
            </span>
            <a href={result.explorerUrl} target="_blank" rel="noreferrer">
              Open in Stellar Expert →
            </a>
          </div>
          {result.matchedPayment && (
            <p className="mono" style={{ margin: "6px 0" }}>
              Paid {result.matchedPayment.amount} {result.matchedPayment.assetCode} →{" "}
              {result.matchedPayment.to}
            </p>
          )}
          {result.ledger && (
            <p style={{ margin: "4px 0", fontSize: "0.82rem", color: "var(--muted)" }}>
              Ledger #{result.ledger} • {result.createdAt}
            </p>
          )}
          {result.reasons.length > 0 && (
            <ul style={{ margin: "8px 0 0", paddingLeft: 18, color: "var(--warn)", fontSize: "0.84rem" }}>
              {result.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
