# Curated 57 Critical High-Impact Roadmap Issues for Drips Wave (Stellar Wave Program)

This backlog contains **57 critical, production-grade architectural, security, and Web3 integration issues** for `stellar-dove-labs/lumina-pay` — specifically scoped for **High (`200 pts`)** and **Medium (`150 pts`)** Drips Wave complexity tiers (30 High / 27 Medium, zero trivial filler).

> **Maintainer Tip for Drips Wave:** Every issue below represents real, substantive engineering (architecture, cryptography, Soroban contract execution, DEX path payments, multisig workflows, or security hardening) that legitimately qualifies for High (`200 pts`) and Medium (`150 pts`) complexity tiers. Tag **8–12 non-conflicting issues per monthly Wave sprint** via **Maintainers → Issues**.

---

## Track 1: Non-Custodial Wallet & Multi-Provider Signing Architecture

### 1. `[feat]: Integrate Stellar Wallets Kit supporting Freighter, xBull, Albedo, Rabet, and Lobstr`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `wallet`
- **Scope:** Replace the single Freighter adapter in `src/lib/stellar/wallet.ts` with a unified multi-wallet provider registry (`WalletProviderContext`) supporting Freighter, xBull, Albedo, Rabet, and Lobstr Signer with network mismatch detection and persistent session reconnection.
- **Acceptance Criteria:**
  - Displays clean wallet selection modal with installed-extension detection and graceful fallback messages.
  - Detects when connected wallet network passphrase mismatches Lumina Pay's active Testnet/Mainnet toggle and blocks signing until switched.
  - Unit tests cover provider adapter contracts, network-mismatch guards, and disconnect cleanup.

### 2. `[feat]: Implement end-to-end client-side Stellar XDR payment transaction builder and wallet signing`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `wallet`
- **Scope:** Build a direct 1-click **Pay Now with Connected Wallet** flow on `/pay/[payload]` that fetches the payer's Horizon sequence number, constructs a Stellar payment XDR (supporting native XLM and issued USDC/EURC with `MEMO_TEXT`), invokes wallet signing, submits to Horizon, and automatically triggers on-chain receipt verification.
- **Acceptance Criteria:**
  - Pre-checks payer trustline and sufficient balance (including XLM base reserve + tx fee) before prompting wallet signature.
  - Surfaces exact Horizon `tx_failed` / `op_no_trust` / `op_underfunded` result codes clearly in UI.
  - Unit tested with mocked Horizon sequence/submit responses and signer callbacks.

### 3. `[feat]: Add hardware wallet signing support via Ledger WebHID / WebUSB Stellar transport`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `security`, `wallet`
- **Scope:** Implement a hardware-wallet signing adapter supporting Ledger Nano S/X/Flex Stellar app over WebHID/WebUSB for high-value treasury and DAO invoice settlements, with clear on-device hash confirmation prompts.
- **Acceptance Criteria:**
  - Supports BIP-44 derivation path selection (`44'/148'/0'`, etc.) and clean error recovery when Ledger Stellar app is locked or closed.
  - Strictly isolated behind dynamic client-only import so SSR builds stay clean.

### 4. `[feat]: Add WalletConnect v2 Stellar namespace (stellar:pubnet / stellar:testnet) mobile signing`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `wallet`
- **Scope:** Integrate WalletConnect v2 pairing QR modal and `stellar_signAndSubmitXDR` / `stellar_signXDR` RPC methods so mobile Stellar wallets (Lobstr, Freighter Mobile) can settle desktop Lumina Pay invoices seamlessly.
- **Acceptance Criteria:**
  - Handles session expiry, pairing timeout, and user rejection cleanly without leaving stale modals.
  - Configurable via `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` with clean disabled state when unset.

### 5. `[feat]: Implement automatic USDC/EURC ChangeTrust pre-flight check and 1-click trustline setup`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `wallet`
- **Scope:** Inspect payer and recipient Horizon balances on `/pay/[payload]` and warn immediately if either account lacks a trustline for the invoice's USDC/EURC issuer, offering a 1-click `ChangeTrust` transaction builder for the payer.
- **Acceptance Criteria:**
  - Differentiates `missing_trustline`, `insufficient_balance`, and `unfunded_destination` (offering `CreateAccount` check for XLM).
  - Covered by unit tests against mocked Horizon account responses.

### 6. `[feat]: Implement Passkey / Soroban Smart Wallet (WebAuthn secp256r1) checkout authentication`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `security`, `wallet`
- **Scope:** Add experimental WebAuthn / Passkey smart-wallet support for Stellar Protocol 23+ `secp256r1` Soroban contract accounts (`C...`), enabling seedless biometric signing for USDC invoice settlements.
- **Acceptance Criteria:**
  - Detects WebAuthn platform authenticator support cleanly and builds Soroban auth entry payloads for `C...` accounts.
  - Includes comprehensive unit tests for WebAuthn assertion normalization.

### 7. `[feat]: Add live connected-wallet portfolio header showing real-time XLM, USDC, and EURC balances`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `wallet`
- **Scope:** Fetch and display the connected account's live Horizon balances (XLM available minus minimum reserve, USDC, EURC) with auto-refresh after settlement and Testnet Friendbot 1-click funding button when on Testnet.
- **Acceptance Criteria:**
  - Accurately computes spendable XLM (`balance - (2 + subentry_count) * 0.5 XLM`).
  - Testnet Friendbot button is strictly hidden on Mainnet.

### 8. `[feat]: Add fee-bump transaction sponsorship (SEP-10 / Sponsor Relayer) for gasless USDC checkouts`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `wallet`
- **Scope:** Build an opt-in server-side `/api/sponsor` Fee-Bump Transaction wrapper allowing merchants to sponsor XLM network fees for their customers paying USDC invoices so payers need zero XLM gas.
- **Acceptance Criteria:**
  - Enforces strict inner-transaction validation (destination allowlist, max fee ceiling, single payment op only) so the sponsor key cannot be drained.
  - Comprehensive security unit tests prove unauthorized inner ops are rejected.

---

## Track 2: Soroban Smart Contract Integration (`stream-vault` & `revenue-splitter`)

### 9. `[feat]: Build full Soroban Stream-Vault checkout flow — pay invoices as linear vesting streams`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `soroban`, `architecture`
- **Scope:** Wire `/pay/[payload]` directly to Stellar Dove Labs' live `stream-vault` contract (`CDAHKYZJN6N62JRA44V3ARI3CUL4236QM2HRHISOFS5QBLRWMHW3WYST`) so clients can fund milestone/retainer invoices as on-chain linear vesting streams via Soroban RPC simulation, wallet signing, and submission.
- **Acceptance Criteria:**
  - Simulates `create_stream` via Soroban RPC to auto-populate footprint and `minResourceFee` before wallet signing.
  - Displays live streaming progress bar and link to the deployed stream ID post-confirmation.

### 10. `[feat]: Build interactive Soroban Stream Management Dashboard (withdraw, pause, resume, cancel)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `soroban`
- **Scope:** Add a `/streams` App Router view querying `get_sender_streams` and `get_recipient_streams` from `stream-vault`, rendering live per-second client-side vested balance counters and interactive buttons for `withdraw`, `top_up`, `pause_stream`, `resume_stream`, and `cancel_stream`.
- **Acceptance Criteria:**
  - Client-side live accrual ticker matches Rust contract `compute_vested_amount` math to the exact stroop.
  - Disables unauthorized actions based on whether connected wallet is `sender` or `recipient`.

### 11. `[feat]: Build atomic multi-recipient Soroban Revenue-Splitter pool creator & claim portal`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `soroban`, `architecture`
- **Scope:** Add a `/splits` route integrating live `revenue-splitter` (`CATBD6YESL3R2RS2M35B7O5MHN2BNARR3WU2XNXXJNE2FMVRC25F6ZPZ`) so teams/DAOs can deploy new split pools (`create_pool`), attach a pool ID directly to Lumina Pay invoices (`deposit`), and let members pull earnings (`claim`).
- **Acceptance Criteria:**
  - Validates sum == 10,000 bps and unique addresses before RPC simulation.
  - Displays exact claimable vs. already-claimed balances per recipient.

### 12. `[feat]: Add Soroban RPC transaction simulation pre-flight panel with XLM fee & footprint preview`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `soroban`
- **Scope:** Before signing any Soroban contract call in Lumina Pay, call `simulateTransaction` on Soroban RPC and render a transparent confirmation sheet showing estimated CPU %, memory %, ledger read/write count, restore preamble warning (if any), and exact XLM fee.
- **Acceptance Criteria:**
  - Automatically prompts a `RestoreFootprint` transaction when `restorePreamble` is returned by RPC.
  - Unit tests cover normal simulation, error response, and archived-state restore handling.

### 13. `[feat]: Build automatic Stellar Asset Contract (SAC) resolver for USDC, EURC, and native XLM`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `soroban`
- **Scope:** Derive deterministic Soroban SAC contract IDs (`C...`) for native XLM, USDC, and EURC across Testnet and Mainnet so `stream-vault` and `revenue-splitter` invocations never require users to paste raw SAC addresses manually.
- **Acceptance Criteria:**
  - Verified against Stellar Testnet and Mainnet canonical SAC contract IDs via deterministic unit tests.

### 14. `[feat]: Add Soroban contract event indexer displaying real-time stream & split activity timeline`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `soroban`, `indexer`
- **Scope:** Query Soroban RPC `getEvents` filtered by `stream-vault` and `revenue-splitter` contract IDs to render a live audit timeline (`StreamCreated`, `StreamWithdrawn`, `StreamCanceled`, `PoolFunded`, `ShareClaimed`) linked to Stellar Expert.
- **Acceptance Criteria:**
  - Decodes XDR event topics/payloads cleanly and supports cursor pagination without duplicate entries.
  - Unit tests verify XDR event decoding against fixture payloads.

### 15. `[feat]: Add client-side Soroban storage TTL health monitor & 1-click ExtendFootprintTTL action`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `soroban`, `security`
- **Scope:** Inspect persistent stream and split pool entry TTLs via Soroban RPC `getLedgerEntries` and surface a warning banner with a 1-click `ExtendFootprintTTL` transaction when any active stream is within 7 days of archival.
- **Acceptance Criteria:**
  - Accurately computes remaining days from `liveUntilLedgerSeq - latestLedger`.
  - Unit tests cover healthy, warning, and archived states.

### 16. `[feat]: Support custom user-deployed stream-vault / revenue-splitter contract IDs with ABI verification`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `soroban`
- **Scope:** Allow DAO treasuries to plug their own deployed `stream-vault` or `revenue-splitter` contract IDs into Lumina Pay settings while verifying on-chain WASM contract spec compatibility before enabling writes.
- **Acceptance Criteria:**
  - Validates `C...` StrKey format and probes `get_config` / `pool_count` via read-only simulation before saving.

---

## Track 3: Stellar Path Payments, DEX Quotes & SEP-24/SEP-38 Fiat On-Ramps

### 17. `[feat]: Implement Stellar DEX Strict-Receive Path Payments ("Pay in any asset, merchant gets USDC")`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `payments`
- **Scope:** Query Horizon `/paths/strict-receive` on `/pay/[payload]` so a payer holding XLM or EURC can settle a USDC invoice atomically through Stellar's built-in DEX / liquidity pools with configurable slippage protection (`sendMax`).
- **Acceptance Criteria:**
  - Displays live conversion rate, intermediate hops, slippage tolerance selector (`0.5%`, `1%`, `2%`), and `sendMax` ceiling before signing.
  - Builds `pathPaymentStrictReceive` XDR cleanly; covered by mocked Horizon path-finding unit tests.

### 18. `[feat]: Integrate SEP-1 / SEP-10 / SEP-24 / SEP-38 fiat on-ramp checkout ("Pay with Bank / Card -> USDC")`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `payments`
- **Scope:** Integrate Stellar Anchor discovery (`stellar.toml`), SEP-10 auth, SEP-38 firm FX quotes, and SEP-24 hosted deposit popups into `/pay/[payload]` so clients without crypto can pay Stellar invoices via local fiat rails.
- **Acceptance Criteria:**
  - Validates Anchor `SIGNING_KEY` and HTTPS endpoints strictly; supports testing locally against a Mock Anchor URL on Testnet.
  - Cleanly handles popup completion (`postMessage`) and transaction polling.

### 19. `[feat]: Implement Claimable Balance checkout mode for recipients without an active USDC trustline`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `payments`, `architecture`
- **Scope:** When Horizon detects that an invoice destination lacks a USDC/EURC trustline, offer a **Send as Claimable Balance** mode with optional expiration clawback predicate so payments never fail due to missing trustlines, plus a `/claims` inbox for merchants to claim incoming balances.
- **Acceptance Criteria:**
  - Constructs `CreateClaimableBalance` with unconditional recipient claimant + post-deadline sender reclaim predicate.
  - Queries Horizon `/claimable_balances?claimant=...` and builds 1-click `ChangeTrust` + `ClaimClaimableBalance` atomic tx.

### 20. `[feat]: Add multi-currency fiat reference display with verifiable FX oracle / SDEX orderbook pricing`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `payments`
- **Scope:** Fetch live Stellar DEX orderbook mid-prices (`/order_book`) for `XLM/USDC` and `EURC/USDC` (with graceful offline fallback) so merchants can enter invoice amounts in USD/EUR and lock exact XLM/USDC stroop totals at creation time.
- **Acceptance Criteria:**
  - Displays clear price timestamp and staleness warning if quote is > 60 seconds old.
  - Covered by mocked Horizon orderbook tests.

### 21. `[feat]: Implement atomic multi-operation batch split payment (single Stellar tx for up to 10 recipients)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `payments`, `architecture`
- **Scope:** For invoices configured with `splits` (summing to 10,000 bps) without deploying a Soroban pool, construct a single atomic Stellar transaction containing `N` `payment` operations (one per recipient) using `computeSplitAllocations` so all team members get paid simultaneously in one 5-second ledger close.
- **Acceptance Criteria:**
  - Enforces exact dust handling policy (explicitly routing 1–9 stroops dust to primary recipient or treasury) and verifies every recipient has an active trustline before signing.
  - Unit tests prove atomic sum == exact invoice total.

### 22. `[feat]: Add partial payment tracking and multi-transaction invoice balance reconciliation`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `payments`
- **Scope:** Upgrade `/api/verify` and Horizon reconciliation to aggregate multiple payments sharing an invoice's `destination`, `assetCode`, and `memo` (e.g., two 50% milestone payments), tracking `paidStroops`, `remainingStroops`, `overpaidStroops`, and `Partially Paid` vs `Fully Settled` status.
- **Acceptance Criteria:**
  - Uses exact `bigint` stroop aggregation across Horizon account payment history filtered by `memo`.
  - Unit tests cover single full payment, 2-part installment settlement, overpayment, and wrong-asset exclusion.

### 23. `[feat]: Add refund & credit-note workflow linked to original settled transaction hash`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `payments`
- **Scope:** Allow merchants verifying a settled receipt to generate a 1-click full or partial refund transaction back to `matchedPayment.from` with memo referencing `REF:<invoiceId>`, producing a downloadable cryptographic Refund Receipt JSON.
- **Acceptance Criteria:**
  - Validates refund amount `<= matchedPayment.amount` in exact stroops before signing.

### 24. `[feat]: Add SEP-7 QR code generator with real-time scannable SVG and camera QR scanner`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `payments`
- **Scope:** Render a crisp, zero-external-API inline SVG QR code encoding the invoice's `web+stellar:pay?...` SEP-7 URI on `/pay/[payload]` (with downloadable PNG/SVG export) so mobile Stellar wallets (Lobstr, Freighter Mobile) can scan and pay instantly.
- **Acceptance Criteria:**
  - Verifies generated QR payload decodes back to the exact SEP-7 URI in automated tests.

---

## Track 4: Multisig Treasury Approvals & Enterprise Escrow Workflows

### 25. `[feat]: Build M-of-N Stellar Multisig Proposal & Co-Signing Queue (/treasury)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `multisig`, `security`
- **Scope:** Implement a non-custodial multisig approval board where DAO/company operators propose invoice payouts, inspect account signer weights from Horizon (`/accounts/:id`), collect partial XDR signatures from M-of-N signers, merge signatures, and broadcast once threshold weight is satisfied.
- **Acceptance Criteria:**
  - Computes exact accumulated signer weight vs. `med_threshold` / `high_threshold` from live Horizon account signers.
  - Rejects duplicate signatures from the same signer key and verifies XDR hash consistency before merging.

### 26. `[feat]: Add time-locked escrow invoice mode using Stellar Pre-Authorized Transactions & TimeBounds`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `security`
- **Scope:** Support milestone escrow payments utilizing Stellar `minTime` / `maxTime` bounds and pre-authorized transaction hashes (`PRE_AUTH_TX`) so payers can fund conditional deliverables without trusting a centralized custodian.
- **Acceptance Criteria:**
  - Validates `minTime < maxTime` and renders clear unlock/expiry countdown timers on checkout.
  - Unit tests verify time-bound envelope construction and expiry validation.

### 27. `[feat]: Build DAO Payroll Batch Runner (CSV upload -> multi-recipient payment or stream-vault batch)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `payments`
- **Scope:** Add `/payroll` accepting a CSV of `(recipient_name, stellar_address, asset_code, amount, memo)` rows, validating all addresses, balances, and trustlines upfront, and executing chunked atomic Stellar payment batches (or Soroban streams) with per-row receipt links.
- **Acceptance Criteria:**
  - Strict CSV parser rejecting malformed rows, duplicate memos, or invalid StrKeys with exact line-number diagnostics.
  - Unit tests cover 50-row payroll chunking, error reporting, and exact total stroop summation.

### 28. `[feat]: Add Role-Based Organization Workspace & Address Book with StrKey verification`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `multisig`
- **Scope:** Implement a local encrypted/exportable Address Book & Saved Split Templates manager allowing teams to save verified vendor/contractor Stellar addresses with labels, federation addresses (`alice*domain.com`), and memo requirements (preventing copy-paste address poisoning).
- **Acceptance Criteria:**
  - Exports/imports JSON address books with strict schema validation and StrKey checksum verification.

### 29. `[feat]: Add invoice approval & dispute state machine with signed off-chain attestations`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `security`, `multisig`
- **Scope:** Let clients and merchants exchange signed Ed25519 off-chain status attestations (`APPROVED`, `DISPUTED`, `REVISION_REQUESTED`) tied to the invoice SHA-256 digest before on-chain settlement, creating a tamper-evident commercial audit trail.
- **Acceptance Criteria:**
  - Verifies every attestation signature against the signer's Stellar `G...` public key using Web Crypto / Ed25519.
  - Unit tests prove tampering with any line item invalidates existing approval attestations.

### 30. `[feat]: Add configurable spending limits & velocity guardrails for connected treasury accounts`
- **Complexity:** Medium (150 pts)
- **Labels:** `security`, `multisig`
- **Scope:** Enforce configurable per-invoice and 24-hour rolling payout warnings/caps in the Lumina Pay treasury UI, requiring explicit double-confirmation and multisig escalation when an invoice exceeds the org's threshold.
- **Acceptance Criteria:**
  - Computes rolling 24h outflows from Horizon account history in exact stroops; covered by unit tests.

### 31. `[feat]: Add Stellar Federation (SEP-2) address resolution in invoice & split recipient inputs`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `payments`
- **Scope:** Allow entering `name*domain.com` federation addresses in destination and split inputs, resolving them via SEP-1 `FEDERATION_SERVER` into verified `G...` accounts + required memos with clear visual confirmation of the resolved public key.
- **Acceptance Criteria:**
  - Enforces HTTPS on federation endpoints and auto-populates mandatory federation memos so exchange deposits never lose funds.

---

## Track 5: Real-Time Horizon SSE Indexer, Webhooks & Receipt Proofs

### 32. `[feat]: Implement real-time Horizon Server-Sent Events (SSE) payment listener on checkout page`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `indexer`
- **Scope:** Connect `/pay/[payload]` to Horizon's streaming SSE endpoint (`/accounts/:dest/payments?cursor=now`) so the checkout screen automatically detects incoming settlement within 5 seconds of ledger close—zero manual hash pasting required!
- **Acceptance Criteria:**
  - Handles automatic SSE reconnection with `last_paging_token` cursor persistence and clean `EventSource.close()` on unmount.
  - Verifies matched payment against exact invoice asset, minimum stroop amount, and transaction memo before flipping UI to **Paid**.

### 33. `[feat]: Build verifiable cryptographic Receipt Proof JSON & offline verifier (/verify)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `security`, `indexer`
- **Scope:** Generate a portable `LuminaReceiptProof` JSON bundle containing the invoice hash, Stellar transaction hash, ledger sequence, XDR result meta digest, and Horizon verification snapshot, plus a standalone `/verify` page that re-validates any uploaded receipt proof live against Horizon.
- **Acceptance Criteria:**
  - Detects tampered invoice totals, altered destinations, or mismatched transaction hashes immediately.
  - Unit tests cover valid proofs and 4 distinct tampering vectors.

### 34. `[feat]: Add merchant webhook dispatcher with HMAC-SHA256 signed settlement notifications`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `indexer`
- **Scope:** Build an opt-in server-side settlement webhook engine (`/api/webhooks/dispatch`) delivering `invoice.settled` and `invoice.partial` JSON events signed with `X-Lumina-Signature` (HMAC-SHA256 + timestamp replay header) and exponential backoff retries.
- **Acceptance Criteria:**
  - Enforces HTTPS target URLs and blocks private/loopback IP ranges (SSRF protection).
  - Includes signature verification helper + unit tests.

### 35. `[feat]: Add printable & downloadable PDF / A4 Invoice and Paid Receipt generator`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `payments`
- **Scope:** Implement a clean client-side printable invoice & verified settlement receipt view (including QR code, Stellar transaction hash, ledger number, timestamp, itemized table, and split breakdown) with dedicated `@media print` A4 styling and PDF export.
- **Acceptance Criteria:**
  - Renders crisp light-mode printable invoice/receipt layout without UI navigation chrome.

### 36. `[feat]: Add Horizon rate-limit, failover, and custom RPC/Horizon endpoint configuration`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `indexer`
- **Scope:** Upgrade `src/lib/stellar/horizon.ts` and `src/lib/stellar/soroban.ts` to support primary + fallback Horizon/Soroban RPC URLs, automatic retry on HTTP `429`/`503` honoring `Retry-After`, and configurable endpoints via environment variables.
- **Acceptance Criteria:**
  - Seamlessly fails over to secondary Horizon endpoint when primary returns 503; covered by unit tests.

### 37. `[feat]: Build Merchant Analytics & Settlement History Dashboard (/dashboard)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `indexer`
- **Scope:** Add a `/dashboard` page aggregating a merchant's Horizon incoming payments (grouped by asset: USDC, XLM, EURC), displaying 30-day volume charts, settlement count, average invoice size, and filterable transaction table matched against saved local invoices.
- **Acceptance Criteria:**
  - Paginates Horizon `/accounts/:id/payments` safely with memo-based invoice correlation.
  - All totals computed in exact `bigint` stroops.

### 38. `[feat]: Add short-URL & server-side encrypted invoice storage adapter (optional Postgres / KV)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`
- **Scope:** Introduce a pluggable `InvoiceStore` interface (`StatelessUrlStore` default + optional server-side `KvInvoiceStore` via `/api/invoices`) so long multi-line/multi-split invoices can be shared as compact `/pay/inv_abc123` short links while preserving full stateless compatibility.
- **Acceptance Criteria:**
  - Cleanly detects whether `/pay/[payload]` is a short ID or a base64url stateless payload.
  - Unit tests cover store CRUD, TTL expiration, and malformed ID handling.

---

## Track 6: Security Hardening, Cryptographic Invoice Signing & Anti-Phishing

### 39. `[security]: Implement Ed25519 Cryptographically Signed Invoices (tamper-proof payment links)`
- **Complexity:** High (200 pts)
- **Labels:** `security`, `architecture`
- **Scope:** Allow merchants to sign their invoice payload hash with their Stellar keypair (`issuerSignature` + `issuerPublicKey`), and visually display a **Cryptographically Verified Issuer** badge on `/pay/[payload]` (or a prominent red **Tampered Link Warning** if anyone modifies the destination address or amount in the URL!).
- **Acceptance Criteria:**
  - Canonical JSON serialization (`JCS` sorted keys) ensures deterministic SHA-256 hashing across browsers and Node.
  - Unit tests verify valid Ed25519 signatures and prove 1-character destination tampering triggers immediate rejection.

### 40. `[security]: Upgrade StrKey validation to full Base32 + CRC16-XModem checksum verification`
- **Complexity:** Medium (150 pts)
- **Labels:** `security`
- **Scope:** Replace regex-only `isValidStellarAddress` in `src/lib/stellar/validation.ts` with full Stellar StrKey Base32 decoding, version-byte inspection (`G`, `M`, `C`), and CRC16-XModem checksum validation to prevent mistyped addresses from burning funds.
- **Acceptance Criteria:**
  - Rejects any 56-char `G...`/`C...` string with a single-character typo.
  - Unit tested against official Stellar StrKey test vectors and corrupted checksums.

### 41. `[security]: Add strict Content-Security-Policy (CSP), security headers, and API rate limiting`
- **Complexity:** Medium (150 pts)
- **Labels:** `security`, `devops`
- **Scope:** Configure strict security headers in `next.config.ts` / Next.js middleware (`Content-Security-Policy`, `X-Frame-Options: DENY`, `Referrer-Policy`, `X-Content-Type-Options`) and add sliding-window IP rate limiting on `/api/verify` to prevent Horizon proxy abuse.
- **Acceptance Criteria:**
  - `/api/verify` returns HTTP `429` with `Retry-After` when threshold is exceeded without blocking normal checkout traffic.
  - Covered by middleware unit tests.

### 42. `[security]: Add SEP-1 Domain Verification Badge (verify merchant home_domain matches issuer signing key)`
- **Complexity:** High (200 pts)
- **Labels:** `security`, `payments`
- **Scope:** Allow merchants to attach an optional `issuerDomain` (e.g., `stellardovelabs.org`) to signed invoices; on `/pay/[payload]`, fetch `https://<issuerDomain>/.well-known/stellar.toml` server-side and verify the invoice's destination or signing key appears in `ACCOUNTS` / `SIGNING_KEY` to defeat merchant impersonation phishing!
- **Acceptance Criteria:**
  - Includes SSRF private-IP guard on server-side `stellar.toml` fetches.
  - Displays clear Verified Domain vs. Unverified Domain indicator on checkout.

### 43. `[security]: Add invoice expiration enforcement, dust-attack filtering, and memo injection guards`
- **Complexity:** Medium (150 pts)
- **Labels:** `security`
- **Scope:** Enforce `dueDate` / `expiresAt` policies on `/pay/[payload]` (preventing payment of expired FX-quoted invoices), enforce strict 28-byte UTF-8 byte-length validation on `MEMO_TEXT` (note: multi-byte emoji can exceed 28 bytes even when `.length <= 28`!), and filter sub-minimum dust payments in receipt verification.
- **Acceptance Criteria:**
  - Measures UTF-8 byte length via `TextEncoder().encode(memo).length <= 28`.
  - Unit tests cover multi-byte Unicode memos and expired invoice checkout locks.

### 44. `[security]: Implement deterministic payload size limits & strict runtime schema sanitizer`
- **Complexity:** Medium (150 pts)
- **Labels:** `security`
- **Scope:** Harden `decodeInvoicePayload` in `src/lib/stellar/sep7.ts` against DoS payloads: cap raw encoded payload size (<= 16 KiB), max line items (<= 50), max split recipients (<= 32), strip control characters, and enforce strict field types on every property.
- **Acceptance Criteria:**
  - Rejects oversized, prototype-polluting (`__proto__`, `constructor`), or malformed payloads with descriptive errors; covered by security fuzz tests.

### 45. `[security]: Add human-readable transaction diff summary ("What You Are Signing") before wallet prompt`
- **Complexity:** Medium (150 pts)
- **Labels:** `security`, `wallet`
- **Scope:** Build a pre-signing XDR decoder modal that parses the exact transaction envelope about to be sent to the user's wallet and displays: network (Testnet vs. Mainnet warning), exact operation count, destination address, asset issuer, amount, memo, and max fee.
- **Acceptance Criteria:**
  - Ensures users never blind-sign raw base64 XDR strings; covered by unit tests.

---

## Track 7: Accounting Exports, Tax/ERP Integrations & Recurring Billing Engine

### 46. `[feat]: Add multi-format accounting & tax ledger exporter (CSV, QuickBooks IIF/CSV, JSON-LD)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `accounting`
- **Scope:** Export settled invoices, split payouts, and Horizon network fees into accountant-ready CSV and QuickBooks/Xero-compatible formats with exact ISO-8601 timestamps, transaction hashes, asset codes, and stroop-accurate amounts.
- **Acceptance Criteria:**
  - Properly escapes CSV formula-injection characters (`=`, `+`, `-`, `@`) to protect Excel/Sheets users!
  - Unit tests verify RFC-4180 escaping and formula-injection sanitization.

### 47. `[feat]: Implement VAT / GST / withholding tax and discount line-item engine in exact stroops`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `accounting`
- **Scope:** Extend `InvoicePayload` and `src/lib/stellar/validation.ts` to support basis-point tax rates (`taxBps`, e.g., 750 = 7.50% VAT) and percentage/fixed discounts computed cleanly in `bigint` stroops with explicit rounding rules (`HALF_UP`).
- **Acceptance Criteria:**
  - Displays Subtotal, Discount, Tax, and Grand Total clearly on builder, checkout, and printable PDF.
  - Unit tests cover edge cases (0% tax, fractional stroop rounding, discount > subtotal rejection).

### 48. `[feat]: Build Recurring Subscription & Retainer Billing Manager backed by soroban-stream-vault`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `soroban`, `architecture`
- **Scope:** Add `/subscriptions` allowing SaaS/agencies to define monthly USDC/XLM retainer plans (with optional cliff & cancelability), generate a subscriber checkout link that creates a `stream-vault` stream on-chain, and track accrued vs. claimed recurring revenue.
- **Acceptance Criteria:**
  - Converts monthly billing rates into exact `StreamSchedule` timestamps and `total_amount` stroops without rounding loss.
  - Unit tests verify 30-day, 90-day, and 365-day schedule conversions.

### 49. `[feat]: Add multi-recipient Split Template Editor inside the main Invoice Builder UI`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `payments`
- **Scope:** Expose an interactive Split Recipients section inside `LuminaWorkspace.tsx` allowing merchants to split any invoice across up to 10 collaborators (with live remaining-bps meter, auto-balance button, and live preview of exact stroop payouts per collaborator).
- **Acceptance Criteria:**
  - Encodes validated `splits` into `/pay/[payload]` and displays exact allocations on the checkout page.
  - Prevents link generation if shares do not sum to 10,000 bps.

### 50. `[feat]: Add Local Encrypted Invoice Vault (IndexedDB + Web Crypto AES-GCM backup/restore)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `security`
- **Scope:** Persist created invoices, draft templates, and verified receipts locally in IndexedDB with optional passphrase-protected AES-256-GCM encrypted JSON backup export/import—preserving 100% privacy with zero central server database.
- **Acceptance Criteria:**
  - Uses PBKDF2 (`>= 100,000` iterations) + random salt/IV per export via standard Web Crypto API.
  - Unit tests verify encrypt/decrypt round-trip and wrong-passphrase rejection.

### 51. `[feat]: Add Stellar Mainnet & Testnet Asset Registry with verified Circle USDC / EURC metadata`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `payments`
- **Scope:** Support extensible verified Stellar asset catalogs (XLM, USDC, EURC, PYUSD, custom SEP-1 assets via domain lookup) displaying official issuer verification badges so payers never accidentally accept spoofed tokens with identical asset codes.
- **Acceptance Criteria:**
  - Always pairs non-native assets with exact `assetCode:assetIssuer` identity across SEP-7 URIs and Horizon receipt checks.

---

## Track 8: Performance, Accessibility, E2E Testing & Observability

### 52. `[test]: Build full Playwright End-to-End browser test suite covering builder, checkout, and API`
- **Complexity:** High (200 pts)
- **Labels:** `testing`, `devops`
- **Scope:** Add Playwright E2E tests automating: invoice creation → line-item editing → shareable `/pay/[payload]` navigation → SEP-7 URI assertion → mocked `/api/verify` verified & rejected receipt flows → responsive mobile viewport checks.
- **Acceptance Criteria:**
  - Runs headless in GitHub Actions CI against production `next build` + `next start`.

### 53. `[feat]: Implement WCAG 2.1 AA accessibility audit, keyboard navigation, and screen-reader announcements`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `accessibility`
- **Scope:** Add ARIA live regions (`aria-live="polite"`) for wallet connect, copy-link, and Horizon verification results, full keyboard focus management across forms/modals, high-contrast color validation, and automated `axe` accessibility checks.
- **Acceptance Criteria:**
  - Zero critical/serious WCAG 2.1 AA violations on `/` and `/pay/[payload]`.

### 54. `[feat]: Add full Internationalization (i18n) framework with locale-aware currency & date formatting`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `i18n`
- **Scope:** Implement typed multi-language support (English, Spanish, French, Portuguese) for checkout pages and receipts so global Stellar freelancers and cross-border payers can read invoices in their native language via `?lang=` or browser locale.
- **Acceptance Criteria:**
  - Strict TypeScript key checking guarantees zero missing translation keys across locales.

### 55. `[feat]: Add OpenGraph dynamic social preview image generator for shared /pay/[payload] links`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `payments`
- **Scope:** Implement Next.js `opengraph-image.tsx` for `/pay/[payload]` rendering a clean preview card (Issuer Name, Invoice Title, Total Amount & Asset, Network badge) when payment links are shared in Slack, Discord, Telegram, or email.
- **Acceptance Criteria:**
  - Safely sanitizes and truncates long strings and handles invalid payloads with a clean generic Lumina Pay fallback card.

### 56. `[tooling]: Add Docker multi-stage standalone production image & docker-compose self-hosting stack`
- **Complexity:** Medium (150 pts)
- **Labels:** `devops`, `tooling`
- **Scope:** Enable Next.js `output: "standalone"` option with a minimal non-root multi-stage `Dockerfile`, `.dockerignore`, healthcheck targeting `/api/health`, and `docker-compose.yml` so DAOs and merchants can self-host Lumina Pay in one command.
- **Acceptance Criteria:**
  - Production Docker image builds cleanly, runs as non-root user, and passes `/api/health` readiness probe.

### 57. `[feat]: Add structured OpenTelemetry / JSON observability logging & `/api/metrics` diagnostics`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `devops`, `architecture`
- **Scope:** Instrument `/api/verify`, `/api/health`, and Horizon/Soroban RPC calls with structured JSON request correlation IDs, upstream latency histograms, error-rate counters, and privacy-safe PII/address redaction.
- **Acceptance Criteria:**
  - Never logs sensitive user tokens or raw secret headers; unit tests verify redaction and latency tracking.
