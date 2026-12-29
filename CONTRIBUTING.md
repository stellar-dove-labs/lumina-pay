# Contributing to Lumina Pay

Thank you for contributing to **Lumina Pay**, maintained by [Stellar Dove Labs](https://github.com/stellar-dove-labs)! Product work should preserve the non-custodial model and exact Stellar asset identity.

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
- Do not add Soroban writes until verified deployment IDs and contract bindings from [`soroban-stream-vault`](https://github.com/stellar-dove-labs/soroban-stream-vault) are available for that network.
- Add unit tests for financial math, wallet boundaries, transaction construction, and receipt validation.

## Working on Issues & Drips Wave

- Once Lumina Pay is approved for the **Stellar Wave Program on Drips Wave** ([drips.network/wave](https://www.drips.network/wave)), apply for Wave-tagged issues through Drips Wave and wait to be assigned before coding.
- For non-Wave open-source contributions, comment on an untagged issue first so maintainers can confirm scope.
- Ensure `npm run typecheck`, `npm test`, and `npm run build` all pass cleanly before opening a PR.
- Reference `Closes #<issue-number>` in your pull request description.

For the current component map and payment flow, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [SECURITY.md](SECURITY.md).
