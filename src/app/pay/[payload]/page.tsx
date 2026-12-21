import Link from "next/link";

import { ReceiptVerifier } from "@/components/ReceiptVerifier";
import { buildInvoiceSep7Uri, decodeInvoicePayload } from "@/lib/stellar/sep7";
import { STELLAR_NETWORKS } from "@/lib/stellar/types";
import {
  computeInvoiceTotalStroops,
  computeSplitAllocations,
  formatStroops,
  parseAmountToStroops,
} from "@/lib/stellar/validation";

export default async function PayCheckoutPage({
  params,
}: {
  params: Promise<{ payload: string }>;
}) {
  const { payload } = await params;

  let invoice;
  try {
    invoice = decodeInvoicePayload(payload);
  } catch (err) {
    return (
      <main className="container">
        <div className="card">
          <h2>Invalid Payment Link</h2>
          <p style={{ color: "var(--danger)" }}>
            {err instanceof Error ? err.message : "Could not decode invoice payload."}
          </p>
          <Link href="/" className="btn">
            ← Return to Lumina Pay
          </Link>
        </div>
      </main>
    );
  }

  const net = STELLAR_NETWORKS[invoice.network];
  const totalStroops = computeInvoiceTotalStroops(invoice.items);
  const formattedTotal = formatStroops(totalStroops, 2);
  const sep7Uri = buildInvoiceSep7Uri(invoice);
  const splitInfo =
    invoice.splits && invoice.splits.length > 0
      ? computeSplitAllocations(totalStroops, invoice.splits)
      : null;

  return (
    <main className="container">
      <header className="topbar">
        <div className="brand">
          <h1>{invoice.title}</h1>
          <span>
            Issued by {invoice.issuerName} • {net.label}
          </span>
        </div>
        <Link href="/" className="btn btn-secondary">
          ← Create New Invoice
        </Link>
      </header>

      <div className="grid">
        <section className="card">
          <h2>Invoice Summary</h2>
          <table className="table">
            <thead>
              <tr>
                <th>Description</th>
                <th>Qty</th>
                <th>Unit ({invoice.assetCode})</th>
                <th>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item, idx) => {
                const sub = parseAmountToStroops(item.unitPrice) * BigInt(item.quantity);
                return (
                  <tr key={idx}>
                    <td>{item.description}</td>
                    <td>{item.quantity}</td>
                    <td>{item.unitPrice}</td>
                    <td>{formatStroops(sub, 2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="total-banner">
            <span>Total Due</span>
            <strong>
              {formattedTotal} {invoice.assetCode}
            </strong>
          </div>

          <h3>Payment Destination</h3>
          <div className="code-box mono">
            <div>Address: {invoice.destination}</div>
            {invoice.memo && <div style={{ marginTop: 4 }}>Memo (TEXT): {invoice.memo}</div>}
          </div>

          <div style={{ marginTop: 16 }}>
            <a href={sep7Uri} className="btn">
              Pay with Stellar Wallet (SEP-7)
            </a>
          </div>

          {splitInfo && (
            <>
              <h3>Multi-Recipient Revenue Split</h3>
              <table className="table">
                <thead>
                  <tr>
                    <th>Recipient</th>
                    <th>Share</th>
                    <th>Amount ({invoice.assetCode})</th>
                  </tr>
                </thead>
                <tbody>
                  {splitInfo.allocations.map((a) => (
                    <tr key={a.address}>
                      <td>{a.label}</td>
                      <td>{(a.shareBps / 100).toFixed(2)}%</td>
                      <td>{a.amountFormatted}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>

        <section className="card">
          <h2>Verify On-Chain Settlement</h2>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem" }}>
            Paste your Stellar transaction hash after paying to verify destination, asset, memo, and
            exact amount directly against {net.label} Horizon.
          </p>
          <ReceiptVerifier
            defaultNetwork={invoice.network}
            expectedDestination={invoice.destination}
            expectedAssetCode={invoice.assetCode}
            expectedMinAmount={formattedTotal}
            expectedMemo={invoice.memo}
          />
        </section>
      </div>
    </main>
  );
}
