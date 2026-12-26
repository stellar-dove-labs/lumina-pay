# Lumina Pay architecture

Lumina Pay is a Next.js App Router application with strict TypeScript. Invoice and payment-link data are client-side and stateless. Browser wallets hold and use all signing authority.

## Product flow

```mermaid
flowchart TD
    Merchant[Merchant] --> Builder[Invoice builder]
    Builder --> Codec[Strict invoice codec]
    Codec --> Link[Shareable checkout URL]
    Payer[Payer] --> Link
    Link --> Review[Invoice and recipient review]
    Review --> Wallet[Varial wallet adapter]
    Wallet --> Preflight[Horizon account and asset checks]
    Preflight --> XDR[Stellar SDK payment transaction]
    XDR --> Approval[Wallet authorization]
    Approval --> Submit[Horizon submission]
    Submit --> Receipt[Receipt verification]
```

## Module boundaries

- `src/lib/stellar/types.ts` contains network, invoice, and receipt types. Testnet and Mainnet endpoints and asset issuers are defined separately.
- `src/lib/stellar/validation.ts` contains StrKey checksum validation, UTF-8 memo validation, exact decimal-to-stroop parsing, item totals, and split allocation.
- `src/lib/stellar/sep7.ts` validates and encodes invoices, caps encoded payloads at 16 KiB, and builds one-recipient SEP-7 URIs. Unknown fields, oversized collections, control characters, invalid issuers, and malformed amounts are rejected.
- `src/lib/stellar/wallet.ts` defines a provider-neutral wallet adapter and the current Varial/Freighter-compatible implementation. The selected network and account are checked again before signing.
- `src/lib/stellar/payments.ts` performs Horizon preflight, constructs classic payment XDR with the Stellar SDK, checks signed XDR against the reviewed transaction hash, and submits it.
- `src/lib/stellar/horizon.ts` loads account balances and verifies completed payment operations against destination, asset code, issuer, minimum amount, and memo.
- `src/lib/stellar/soroban.ts` checks Soroban RPC health. It does not build or submit contract calls.
- `src/app/api/verify/route.ts` validates bounded receipt query inputs and asks Horizon for independent on-chain evidence.
- `src/components/InvoiceCheckout.tsx` owns checkout stages: connect, preflight, review, sign, submit, and receipt verification.
- `src/components/LuminaWorkspace.tsx` owns invoice composition, optional split editing, and shareable link generation.

## Payment lifecycle

1. The checkout decodes and validates the invoice. Destinations and split recipients must be classic G-addresses for classic payment operations.
2. The wallet adapter requests explicit wallet access, reads the account and network, and rejects a network mismatch.
3. Preflight reads the current network fee and reserve, then checks the payer account, native fee balance, asset trustline and amount. It checks that recipients are activated and have the exact issued-asset trustline.
4. The builder creates one `payment` operation for a normal invoice or one operation per split recipient. Every amount is formatted from integer stroops. Fractional split dust goes to the first recipient.
5. Before signing, the checkout renders network, asset issuer, amount, recipient list, memo, current fee, and required XLM reserve.
6. The wallet signs the XDR. Lumina Pay checks the returned transaction source and transaction hash against the reviewed XDR before submission.
7. Horizon submission returns the transaction hash. The app checks the transaction and its operations against the invoice on the same network. A submitted transaction is shown as pending until Horizon confirms the expected receipt.

The application does not rely on a client-only “success” flag. A payment is marked paid only from Horizon verification evidence.

## Financial rules

- One unit is parsed as exactly 10,000,000 stroops. Values use `bigint`; no floating-point currency arithmetic is used.
- Unit amounts and invoice totals are bounded by Stellar’s signed 64-bit stroop amount range.
- Issued assets match both code and issuer. XLM is identified as native.
- A text memo must fit the 28-byte Stellar limit and may not contain control characters.
- Split basis points must total 10,000, recipient addresses must be unique, and the final transaction amount is conserved exactly.
- Account reserve and base fee are read from the selected Horizon network. Mainnet and Testnet passphrases are not inferred from UI state or address format.

## Wallet support

The adapter contract is small: connect to a requested network, return a verified address and network, sign XDR, and disconnect. The current provider uses Stellar’s Varial SDK, which is the maintained successor for Freighter-compatible browser wallet integration. It is loaded only in the browser.

The adapter list can accept additional SEP-43 providers without changing payment construction. The app currently ships only Varial/Freighter-compatible wallet support. Other wallets, WalletConnect sessions, hardware signing, and persisted reconnection are not implemented.

## Soroban boundary

The previous repository contained Testnet stream-vault and revenue-splitter addresses and a CLI command builder, but this checkout had no verified deployment record or contract spec to safely build against. Those addresses and the placeholder CLI write path have been removed from runtime configuration. No Mainnet contract ID is configured.

Before adding Soroban writes, Lumina Pay needs:

- A deployment record with verified contract IDs for each supported network.
- The live contract spec or generated SDK bindings for the exact deployed WASM.
- Verified token contract IDs and method argument types.
- A tested simulation and wallet signing flow for the confirmed contract methods.

Until then, the app exposes Soroban RPC health only and does not claim stream or pool actions are available.

## Verification

`npm test` compiles and runs Node tests for exact arithmetic, split conservation, StrKey validation, payload sanitization, wallet adapter behavior, transaction construction and submission, and Horizon receipt checks. `npm run typecheck` checks the Next.js application. `npm run build` creates the production bundle.
