# Contributing to Lumina Pay

Lumina Pay is maintained by Stellar Dove Labs. Product work should preserve the non-custodial model and exact Stellar asset identity.

## Prerequisites

- Node.js 22.12 or newer
- npm
- A browser wallet on Testnet for manual checkout testing

## Setup and checks

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run dev
```

## Engineering rules

- Use `bigint` stroops for all currency calculations. Do not use floating point for amounts, fees, split shares, or comparisons.
- Bind issued assets to both their code and exact issuer address.
- Never request, store, or log wallet secret keys or signing material.
- Verify submitted transactions against the correct Stellar network before showing a paid state.
- Do not add Soroban writes until the deployment IDs and contract interface are verified for that network.
- Add unit tests for financial math, wallet boundaries, transaction construction, and receipt validation.

For the current component map and payment flow, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
