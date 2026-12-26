# Lumina Pay

[![CI](https://github.com/stellar-dove-labs/lumina-pay/actions/workflows/ci.yml/badge.svg)](https://github.com/stellar-dove-labs/lumina-pay/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Lumina Pay is a non-custodial invoice and payment checkout for Stellar. Merchants create itemized invoices and share stateless payment links. Payers can connect a Varial wallet (Freighter compatible), review a payment, authorize it in their wallet, and check settlement against Horizon.

## What works

- Itemized XLM, USDC, and EURC invoices with exact `bigint` stroop totals.
- Validated, URL-safe invoice links with a 16 KiB payload limit, UTF-8 memo checks, optional due dates, and up to 10 split recipients.
- SEP-7 payment links for single-recipient invoices, including the selected network passphrase and exact issued-asset issuer.
- A wallet adapter boundary and the maintained Stellar Varial SDK for browser connections, disconnection, signing, account lookup, and network detection.
- Direct checkout preflight for account activation, payer funds, exact asset trustlines, recipient trustlines, current transaction fee, and XLM minimum reserve.
- Atomic split payments in a single classic Stellar transaction. Any fractional stroop remainder goes to the first recipient.
- Horizon submission feedback and receipt verification against transaction success, destination, asset issuer, amount, memo, and ledger.
- Testnet and Mainnet configuration kept separate.

Lumina Pay never asks for, stores, or handles a wallet secret. Wallet approval happens in the wallet itself. Invoices and payment links are not stored by a Lumina Pay server.

## Setup

Use Node.js 22.12 or newer and npm.

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The browser wallet checkout requires the Varial extension or a compatible Freighter installation. Start with Testnet and test assets before using Mainnet.

## Create and pay an invoice

1. Choose the Stellar network, enter the merchant account, and add invoice items.
2. Optionally add split recipients. Their basis points must total 10,000.
3. Open or copy the generated `/pay/<payload>` link.
4. On checkout, connect a wallet on the invoice’s network.
5. Run the balance and trustline check. Review recipients, asset issuer, amount, fee, reserve, and memo.
6. Choose **Sign and pay** and approve the transaction in the wallet.
7. Lumina Pay submits the signed transaction to the matching Horizon endpoint and marks the invoice paid only after Horizon verifies the receipt.

Issued assets are identified by both asset code and issuer. The current defaults are Circle USDC and EURC on Mainnet, and the corresponding public test assets on Testnet. A manually supplied invoice issuer is treated as a distinct asset; it is never silently equated with the default token.

SEP-7 represents one payment destination. Split invoices use the direct wallet checkout so the complete split is submitted atomically.

## Network and contract status

Classic XLM, USDC, and EURC payments are supported. A Soroban RPC health helper is present, but stream-vault and revenue-splitter writes are not enabled. The original repository listed Testnet contract IDs without a verified contract interface or deployment record that this application can rely on. Lumina Pay does not use those IDs as production configuration.

Enabling Soroban checkout requires verified contract IDs per network, the deployed contract spec or generated TypeScript bindings, and confirmed token contract IDs and method argument definitions. No contract IDs or ABI are guessed.

The adapter interface supports additional SEP-43 wallet providers, but the current shipped provider is Varial/Freighter compatible. WalletConnect, xBull, LOBSTR, Albedo, hardware wallets, and smart-wallet providers are not currently wired into this app.

## API

- `GET /api/health` returns service and public network endpoint metadata.
- `GET /api/verify?txHash=<64-hex>&network=testnet|mainnet` verifies a transaction against Horizon. Invoice checkout also supplies the expected destination or split recipients, asset identity, amount, and memo.

## Development

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for module boundaries and payment flow. Contributions and verification commands are in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. See [LICENSE](LICENSE).
