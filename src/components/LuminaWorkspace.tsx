"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { buildInvoiceSep7Uri, encodeInvoicePayload } from "@/lib/stellar/sep7";
import {
  AssetCode,
  InvoiceLineItem,
  InvoicePayload,
  STELLAR_NETWORKS,
  StellarNetwork,
} from "@/lib/stellar/types";
import {
  computeInvoiceTotalStroops,
  formatStroops,
  isValidStellarAddress,
} from "@/lib/stellar/validation";
import { connectFreighterWallet } from "@/lib/stellar/wallet";
import { ReceiptVerifier } from "./ReceiptVerifier";

const DEMO_DESTINATION = "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO";

export function LuminaWorkspace() {
  const [network, setNetwork] = useState<StellarNetwork>("testnet");
  const [walletAddr, setWalletAddr] = useState<string | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);

  const [title, setTitle] = useState("Soroban Smart Contract Audit — Sprint 1");
  const [issuerName, setIssuerName] = useState("Stellar Dove Labs");
  const [destination, setDestination] = useState(DEMO_DESTINATION);
  const [assetCode, setAssetCode] = useState<AssetCode>("USDC");
  const [memo, setMemo] = useState("INV-2026-001");
  const [items, setItems] = useState<InvoiceLineItem[]>([
    { description: "Smart Contract Architecture & Security Review", quantity: 1, unitPrice: "450.00" },
    { description: "Testnet Deployment & Footprint Optimization", quantity: 1, unitPrice: "150.00" },
  ]);
  const [copied, setCopied] = useState(false);

  const netConfig = STELLAR_NETWORKS[network];

  async function handleConnectWallet() {
    setWalletError(null);
    try {
      const connected = await connectFreighterWallet();
      setWalletAddr(connected.address);
      setDestination(connected.address);
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : String(err));
    }
  }

  function updateItem(idx: number, patch: Partial<InvoiceLineItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function addItem() {
    setItems((prev) => [...prev, { description: "Deliverable Item", quantity: 1, unitPrice: "50.00" }]);
  }

  function removeItem(idx: number) {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  }

  const computed = useMemo(() => {
    try {
      const totalStroops = computeInvoiceTotalStroops(items);
      const formattedTotal = formatStroops(totalStroops, 2);
      if (!isValidStellarAddress(destination)) {
        return { error: "Destination must be a valid Stellar G... or C... address." };
      }
      const invoice: InvoicePayload = {
        version: 1,
        id: memo || "INV-001",
        title: title.trim() || "Stellar Invoice",
        issuerName: issuerName.trim() || "Merchant",
        network,
        destination: destination.trim(),
        assetCode,
        memo: memo.trim() || undefined,
        items,
      };
      const encoded = encodeInvoicePayload(invoice);
      const sep7Uri = buildInvoiceSep7Uri(invoice);
      return { invoice, formattedTotal, encoded, sep7Uri, error: null };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }, [items, destination, title, issuerName, network, assetCode, memo]);

  async function copyShareLink() {
    if (!computed.encoded || typeof window === "undefined") return;
    const url = `${window.location.origin}/pay/${computed.encoded}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <main className="container">
      <header className="topbar">
        <div className="brand">
          <h1>Lumina Pay</h1>
          <span>Non-Custodial Stellar Invoices, SEP-7 Payment Links & On-Chain Receipts</span>
        </div>

        <div className="row">
          <select
            aria-label="Active Stellar Network"
            value={network}
            onChange={(e) => setNetwork(e.target.value as StellarNetwork)}
            style={{ width: "auto" }}
          >
            <option value="testnet">Stellar Testnet</option>
            <option value="mainnet">Stellar Mainnet</option>
          </select>

          <button className="btn" type="button" onClick={handleConnectWallet}>
            {walletAddr
              ? `${walletAddr.slice(0, 6)}...${walletAddr.slice(-4)}`
              : "Connect Freighter"}
          </button>
        </div>
      </header>

      {walletError && (
        <div className="card" style={{ marginBottom: 20, borderColor: "var(--warn)" }}>
          <strong style={{ color: "var(--warn)" }}>Wallet Notice:</strong> {walletError}
        </div>
      )}

      <div className="grid">
        <section className="card">
          <h2>1. Create Non-Custodial Stellar Invoice</h2>

          <div className="row">
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="issuerName">Merchant / Studio Name</label>
              <input
                id="issuerName"
                value={issuerName}
                onChange={(e) => setIssuerName(e.target.value)}
              />
            </div>
            <div className="field" style={{ width: 130 }}>
              <label htmlFor="assetCode">Asset</label>
              <select
                id="assetCode"
                value={assetCode}
                onChange={(e) => setAssetCode(e.target.value as AssetCode)}
              >
                <option value="USDC">USDC</option>
                <option value="XLM">XLM</option>
                <option value="EURC">EURC</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="invTitle">Invoice Title</label>
            <input id="invTitle" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div className="field">
            <label htmlFor="destination">Recipient Stellar Address (G... or Soroban C...)</label>
            <input
              id="destination"
              className="mono"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="memo">Invoice Memo (max 28 chars)</label>
            <input
              id="memo"
              maxLength={28}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
            />
          </div>

          <h3>Line Items (Exact Stroop Math)</h3>
          {items.map((item, idx) => (
            <div key={idx} className="row" style={{ marginBottom: 10 }}>
              <input
                aria-label="Item description"
                value={item.description}
                onChange={(e) => updateItem(idx, { description: e.target.value })}
                style={{ flex: 2 }}
              />
              <input
                aria-label="Quantity"
                type="number"
                min={1}
                value={item.quantity}
                onChange={(e) =>
                  updateItem(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })
                }
                style={{ width: 70 }}
              />
              <input
                aria-label="Unit price"
                value={item.unitPrice}
                onChange={(e) => updateItem(idx, { unitPrice: e.target.value })}
                style={{ width: 110 }}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => removeItem(idx)}
                title="Remove line item"
              >
                ×
              </button>
            </div>
          ))}
          <button type="button" className="btn btn-secondary" onClick={addItem}>
            + Add Line Item
          </button>

          {computed.error ? (
            <p style={{ color: "var(--danger)", marginTop: 14 }}>{computed.error}</p>
          ) : (
            <div className="total-banner">
              <span>Invoice Total ({netConfig.label})</span>
              <strong>
                {computed.formattedTotal} {assetCode}
              </strong>
            </div>
          )}
        </section>

        <section className="card">
          <h2>2. Shareable Link & SEP-7 Deep Link</h2>
          {!computed.error && computed.encoded && computed.sep7Uri ? (
            <>
              <div className="row" style={{ marginBottom: 12 }}>
                <Link className="btn" href={`/pay/${computed.encoded}`}>
                  Open Checkout Page →
                </Link>
                <button type="button" className="btn btn-secondary" onClick={copyShareLink}>
                  {copied ? "Copied Link!" : "Copy Shareable URL"}
                </button>
              </div>

              <h3>SEP-7 Wallet URI</h3>
              <div className="code-box mono">{computed.sep7Uri}</div>

              <h3>Live Soroban Contract Rails ({netConfig.label})</h3>
              <div className="code-box mono">
                <div>
                  stream-vault:{" "}
                  {netConfig.streamVaultContractId ?? "Deploy to Mainnet to enable"}
                </div>
                <div style={{ marginTop: 6 }}>
                  revenue-splitter:{" "}
                  {netConfig.revenueSplitterContractId ?? "Deploy to Mainnet to enable"}
                </div>
              </div>
            </>
          ) : (
            <p style={{ color: "var(--muted)" }}>
              Fix invoice validation errors on the left to generate your payment link.
            </p>
          )}

          <h2 style={{ marginTop: 28 }}>3. Verify On-Chain Horizon Receipt</h2>
          <ReceiptVerifier
            defaultNetwork={network}
            expectedDestination={isValidStellarAddress(destination) ? destination : undefined}
            expectedAssetCode={assetCode}
            expectedMinAmount={computed.formattedTotal}
            expectedMemo={memo || undefined}
          />
        </section>
      </div>
    </main>
  );
}
