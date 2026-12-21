# Architecture — `lumina-pay`

Lumina Pay is a Next.js App Router (React 19 + strict TypeScript) non-custodial Stellar & Soroban payment dApp separating pure deterministic Stellar protocol logic (`src/lib/stellar/`) from UI and server API routes (`src/app/`, `src/components/`).

---

## System Overview

```mermaid
flowchart TD
    User["Merchant / Freelancer"] --> Builder["LuminaWorkspace UI (/)"]
    Builder --> Codec["Stateless Invoice Codec + SEP-7 Builder"]
    Codec --> Link["Shareable Checkout Route (/pay/[payload])"]
    Payer["Payer / Client"] --> Link
    Payer --> Wallet["Freighter / SEP-7 Wallet"]
    Wallet --> Ledger["Stellar Ledger / Soroban Contracts"]
    Link --> VerifyAPI["/api/verify (Horizon Receipt Verifier)"]
    VerifyAPI --> Horizon["Stellar Horizon REST API"]
    Builder --> Contracts["soroban-stream-vault & revenue-splitter (Testnet)"]
```

---

## Core Modules

- **`src/lib/stellar/validation.ts`** — Pure `bigint` stroop parsing/formatting, itemized invoice total math, and basis-point (`10,000 bps`) split allocation with dust conservation.
- **`src/lib/stellar/sep7.ts`** — SEP-7 `web+stellar:pay` URI builder + base64url stateless invoice payload encoder/decoder with strict schema validation.
- **`src/lib/stellar/horizon.ts`** — Horizon REST client for account balances and transaction receipt verification (`successful`, `destination`, `asset_code`, `amount >= expectedMinAmount`, `memo`).
- **`src/lib/stellar/soroban.ts`** — Soroban RPC health checker and live contract rail helpers targeting `stream-vault` and `revenue-splitter`.
- **`src/lib/stellar/wallet.ts`** — SSR-safe Freighter extension adapter.
- **`src/app/api/verify/route.ts`** — Server-side verification endpoint backing checkout receipt checks.
