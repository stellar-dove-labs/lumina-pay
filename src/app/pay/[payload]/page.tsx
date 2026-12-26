import Link from "next/link";

import { InvoiceCheckout } from "@/components/InvoiceCheckout";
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
  const sep7Uri = invoice.splits?.length ? null : buildInvoiceSep7Uri(invoice);
  const splitInfo =
    invoice.splits && invoice.splits.length > 0
      ? computeSplitAllocations(totalStroops, invoice.splits)
      : null;
  const splitPayments = splitInfo
    ? splitInfo.allocations
        .map((allocation, index) => ({
          destination: allocation.address,
          amount: allocation.amountStroops + (index === 0 ? splitInfo.dustStroops : 0n),
        }))
        .filter((payment) => payment.amount > 0n)
        .map((payment) => ({
          destination: payment.destination,
          minimumAmount: formatStroops(payment.amount, 7),
        }))
    : undefined;
  const assetIssuer =
    invoice.assetCode === "USDC"
      ? invoice.assetIssuer ?? net.usdcIssuer
      : invoice.assetCode === "EURC"
        ? invoice.assetIssuer ?? net.eurcIssuer
        : undefined;
  const expired = Boolean(
    invoice.dueDate && Date.parse(`${invoice.dueDate}T23:59:59.999Z`) < Date.now()
  );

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
            {invoice.dueDate && <div style={{ marginTop: 4 }}>Due date: {invoice.dueDate}</div>}
          </div>

          {!splitInfo && !expired && sep7Uri && (
            <div style={{ marginTop: 16 }}>
              <a href={sep7Uri} className="btn">
                Open in Stellar Wallet (SEP-7)
              </a>
            </div>
          )}
          {splitInfo && <p className="notice notice-warning">This invoice pays each split recipient in one atomic wallet transaction. SEP-7 links cannot represent multi-recipient payments.</p>}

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
          <InvoiceCheckout invoice={invoice} formattedTotal={formattedTotal} expired={expired} />
          <h2 style={{ marginTop: 28 }}>Verify On-Chain Settlement</h2>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem" }}>
            Verify a transaction hash against {net.label} Horizon. A payment is only marked settled after the network confirms its transaction and every expected payment operation.
          </p>
          <ReceiptVerifier
            defaultNetwork={invoice.network}
            expectedDestination={splitInfo ? undefined : invoice.destination}
            expectedAssetCode={invoice.assetCode}
            expectedAssetIssuer={assetIssuer}
            expectedMinAmount={formattedTotal}
            expectedMemo={invoice.memo}
            expectedPayments={splitPayments}
            lockNetwork
          />
        </section>
      </div>
    </main>
  );
}
