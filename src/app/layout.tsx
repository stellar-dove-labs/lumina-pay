import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lumina Pay — Non-Custodial Stellar & Soroban Payments",
  description:
    "Create itemized USDC/XLM invoices, shareable SEP-7 payment links, multi-recipient Soroban revenue splits, and verify on-chain Horizon receipts.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
