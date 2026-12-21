# Lumina Pay

[![CI](https://github.com/stellar-dove-labs/lumina-pay/actions/workflows/ci.yml/badge.svg)](https://github.com/stellar-dove-labs/lumina-pay/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Open-source, **non-custodial Stellar & Soroban invoicing, shareable USDC/XLM payment links, multi-recipient splits, and live Horizon receipt verification dApp**—built by [Stellar Dove Labs](https://github.com/stellar-dove-labs).

Connects seamlessly with Stellar Dove Labs' live deployed [`soroban-stream-vault`](https://github.com/stellar-dove-labs/soroban-stream-vault) smart contracts on Stellar Testnet.

---

## Key Capabilities

- **Stateless Non-Custodial Payment Links (`/pay/[payload]`):** Generate itemized USDC, XLM, or EURC invoices encoded into shareable URL-safe links—zero centralized database required to get started.
- **Exact Integer Stroop Accounting (`bigint`):** Every invoice line item and basis-point (`10,000 bps`) revenue split computes in exact Stellar stroops (`1 unit = 10,000,000 stroops`) with zero floating-point drift.
- **SEP-7 Deep Links (`web+stellar:pay`):** Automatically generates compliant SEP-7 payment URIs for Freighter, Lobstr, and Stellar mobile/browser wallets.
- **Live On-Chain Horizon Receipt Verification (`/api/verify`):** Cross-checks any Stellar Testnet or Mainnet transaction hash against expected destination, asset code, minimum amount, memo, and ledger finality directly via Horizon.
- **Native Soroban Smart Contract Rails:** Pre-wired with live Testnet contracts from [`soroban-stream-vault`](https://github.com/stellar-dove-labs/soroban-stream-vault):
  - `stream-vault`: `CDAHKYZJN6N62JRA44V3ARI3CUL4236QM2HRHISOFS5QBLRWMHW3WYST`
  - `revenue-splitter`: `CATBD6YESL3R2RS2M35B7O5MHN2BNARR3WU2XNXXJNE2FMVRC25F6ZPZ`

---

## Quickstart

```bash
npm install
npm run typecheck
npm test
npm run build
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to build an invoice, open its `/pay/<payload>` checkout route, and verify Testnet/Mainnet receipts live on Horizon.

---

## Contributing & Drips Wave

Lumina Pay participates in the **Stellar Wave Program on Drips Wave** ([drips.network/wave](https://www.drips.network/wave)) with a focused backlog of **high-impact, architectural, and security-critical issues** (Medium & High complexity tiers).

- Read [`CONTRIBUTING.md`](CONTRIBUTING.md), [`SECURITY.md`](SECURITY.md), and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
- Browse open issues labeled `complexity: high` (`200 pts`) and `complexity: medium` (`150 pts`).

---

## License

Licensed under the [MIT License](LICENSE).
