"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { buildInvoiceSep7Uri, encodeInvoicePayload } from "@/lib/stellar/sep7";
import {
  AssetCode,
  InvoiceLineItem,
  InvoicePayload,
  SplitRecipient,
  STELLAR_NETWORKS,
  StellarNetwork,
} from "@/lib/stellar/types";
import {
  computeInvoiceTotalStroops,
  computeSplitAllocations,
  formatStroops,
  isValidStellarAddress,
} from "@/lib/stellar/validation";
import {
  connectWallet,
  disconnectWallet,
  type WalletSession,
} from "@/lib/stellar/wallet";
import { ReceiptVerifier } from "./ReceiptVerifier";

const DEMO_DESTINATION = "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO";

export function LuminaWorkspace() {
  const [network, setNetwork] = useState<StellarNetwork>("testnet");
  const [wallet, setWallet] = useState<WalletSession | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);

  const [title, setTitle] = useState("Soroban Smart Contract Audit — Sprint 1");
  const [issuerName, setIssuerName] = useState("Stellar Dove Labs");
  const [destination, setDestination] = useState(DEMO_DESTINATION);
  const [assetCode, setAssetCode] = useState<AssetCode>("USDC");
  const [memo, setMemo] = useState("INV-2026-001");
  const [items, setItems] = useState<InvoiceLineItem[]>([
    { description: "Smart Contract Architecture & Security Review", quantity: 1, unitPrice: "450.00" },
    { description: "Testnet Deployment & Footprint Optimization", quantity: 1, unitPrice: "150.00" },
  ]);
  const [splits, setSplits] = useState<SplitRecipient[]>([]);
  const [copied, setCopied] = useState(false);

  const netConfig = STELLAR_NETWORKS[network];

  async function handleConnectWallet() {
    setWalletError(null);
    setWalletBusy(true);
    try {
      const connected = await connectWallet(network);
      setWallet(connected);
      setDestination(connected.address);
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : String(err));
    } finally {
      setWalletBusy(false);
    }
  }

  async function handleDisconnectWallet() {
    setWalletError(null);
    setWalletBusy(true);
    try {
      if (wallet) await disconnectWallet(wallet.adapterId);
      setWallet(null);
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : String(err));
    } finally {
      setWalletBusy(false);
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

  function updateSplit(idx: number, patch: Partial<SplitRecipient>) {
    setSplits((prev) => prev.map((split, i) => (i === idx ? { ...split, ...patch } : split)));
  }

  function addSplit() {
    if (splits.length < 10) {
      setSplits((prev) => [...prev, { label: `Recipient ${prev.length + 1}`, address: "", shareBps: 5_000 }]);
    }
  }

  function removeSplit(idx: number) {
    setSplits((prev) => prev.filter((_, i) => i !== idx));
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
        ...(splits.length ? { splits } : {}),
      };
      const encoded = encodeInvoicePayload(invoice);
      const splitResult = splits.length ? computeSplitAllocations(totalStroops, splits) : null;
      const splitAllocations = splitResult?.allocations ?? [];
      const expectedPayments = splitResult
        ? splitResult.allocations
            .map((allocation, index) => ({
              destination: allocation.address,
              amount: allocation.amountStroops + (index === 0 ? splitResult.dustStroops : 0n),
            }))
            .filter((payment) => payment.amount > 0n)
            .map((payment) => ({ destination: payment.destination, minimumAmount: formatStroops(payment.amount, 7) }))
        : undefined;
      const sep7Uri = splits.length ? undefined : buildInvoiceSep7Uri(invoice);
      return { invoice, formattedTotal, totalStroops, encoded, sep7Uri, splitAllocations, expectedPayments, error: null };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }, [items, destination, title, issuerName, network, assetCode, memo, splits]);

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

          {wallet ? (
            <button className="btn btn-secondary" type="button" onClick={handleDisconnectWallet} disabled={walletBusy}>
              {wallet.address.slice(0, 6)}…{wallet.address.slice(-4)} · Disconnect
            </button>
          ) : (
            <button className="btn" type="button" onClick={handleConnectWallet} disabled={walletBusy}>
              {walletBusy ? "Connecting…" : "Connect wallet"}
            </button>
          )}
        </div>
      </header>

      {wallet && wallet.networkPassphrase !== netConfig.passphrase && (
        <div className="notice notice-danger" role="alert">
          Wallet network does not match {netConfig.label}. Switch your wallet network and reconnect before using it.
        </div>
      )}

      {walletError && (
        <div className="card" role="alert" style={{ marginBottom: 20, borderColor: "var(--warn)" }}>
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

          <div className="split-editor">
            <div className="split-heading">
              <div>
                <h3>Optional payment split</h3>
                <p>Send one atomic payment transaction to up to 10 recipients.</p>
              </div>
              <button type="button" className="btn btn-secondary" onClick={addSplit} disabled={splits.length >= 10}>
                + Add recipient
              </button>
            </div>
            {splits.map((split, idx) => (
              <div className="split-row" key={idx}>
                <div className="field">
                  <label htmlFor={`split-label-${idx}`}>Recipient label</label>
                  <input id={`split-label-${idx}`} value={split.label} onChange={(event) => updateSplit(idx, { label: event.target.value })} />
                </div>
                <div className="field split-address-field">
                  <label htmlFor={`split-address-${idx}`}>Stellar account</label>
                  <input id={`split-address-${idx}`} className="mono" value={split.address} onChange={(event) => updateSplit(idx, { address: event.target.value })} />
                </div>
                <div className="field split-share-field">
                  <label htmlFor={`split-share-${idx}`}>Share (bps)</label>
                  <input id={`split-share-${idx}`} type="number" min={1} max={10000} step={1} value={split.shareBps} onChange={(event) => updateSplit(idx, { shareBps: Number(event.target.value) })} />
                </div>
                <button type="button" className="btn btn-secondary" onClick={() => removeSplit(idx)} aria-label={`Remove ${split.label}`}>×</button>
              </div>
            ))}
            {splits.length > 0 && (
              <p className={`split-remaining ${splits.reduce((sum, split) => sum + split.shareBps, 0) === 10000 ? "is-complete" : ""}`}>
                Remaining share: {10000 - splits.reduce((sum, split) => sum + split.shareBps, 0)} bps
              </p>
            )}
            {computed.splitAllocations && computed.splitAllocations.length > 0 && (
              <div className="split-preview">
                {computed.splitAllocations.map((allocation) => (
                  <div key={allocation.address}>
                    <span>{allocation.label} · {(allocation.shareBps / 100).toFixed(2)}%</span>
                    <strong>{allocation.amountFormatted} {assetCode}</strong>
                  </div>
                ))}
                <small>Any fractional stroop remainder is added to the first recipient so the total is conserved.</small>
              </div>
            )}
          </div>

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
          {!computed.error && computed.encoded ? (
            <>
              <div className="row" style={{ marginBottom: 12 }}>
                <Link className="btn" href={`/pay/${computed.encoded}`}>
                  Open Checkout Page →
                </Link>
                <button type="button" className="btn btn-secondary" onClick={copyShareLink}>
                  {copied ? "Copied Link!" : "Copy Shareable URL"}
                </button>
              </div>

              {computed.sep7Uri ? (
                <>
                  <h3>SEP-7 Wallet URI</h3>
                  <div className="code-box mono">{computed.sep7Uri}</div>
                </>
              ) : (
                <p className="notice notice-warning">SEP-7 is a single-recipient format. Use wallet checkout for this split invoice.</p>
              )}

              <h3>Soroban contract payments</h3>
              <p className="notice notice-warning">
                Contract transactions need a verified deployment address and contract interface. This invoice link currently supports classic Stellar payments only.
              </p>
            </>
          ) : (
            <p style={{ color: "var(--muted)" }}>
              Fix invoice validation errors on the left to generate your payment link.
            </p>
          )}

          <h2 style={{ marginTop: 28 }}>3. Verify On-Chain Horizon Receipt</h2>
          <ReceiptVerifier
            defaultNetwork={network}
                expectedDestination={splits.length ? undefined : isValidStellarAddress(destination) ? destination : undefined}
                expectedAssetCode={assetCode}
                expectedAssetIssuer={assetCode === "USDC" ? netConfig.usdcIssuer : assetCode === "EURC" ? netConfig.eurcIssuer : undefined}
                expectedMinAmount={computed.formattedTotal}
                expectedMemo={memo || undefined}
                expectedPayments={computed.expectedPayments}
          />
        </section>
      </div>
    </main>
  );
}
