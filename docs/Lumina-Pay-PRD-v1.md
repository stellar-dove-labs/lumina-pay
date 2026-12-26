# Lumina Pay — Product Requirements Document

| Field             | Value                                    |
| ----------------- | ---------------------------------------- |
| Product           | Lumina Pay                               |
| Repository        | `stellar-dove-labs/lumina-pay`           |
| Document status   | Proposed product baseline                |
| Version           | 1.0                                      |
| Date              | 2026-12-26                               |
| Product direction | Broad, modular Stellar payments platform |

## Table of contents

1. [Executive summary](#1-executive-summary)
2. [Product problem](#2-product-problem)
3. [Vision and positioning](#3-vision-and-positioning)
4. [Target users and jobs to be done](#4-target-users-and-jobs-to-be-done)
5. [Product goals and non-goals](#5-product-goals-and-non-goals)
6. [Platform capability model](#6-platform-capability-model)
7. [Functional requirements](#7-functional-requirements)
8. [Core user journeys](#8-core-user-journeys)
9. [Payment lifecycle and state model](#9-payment-lifecycle-and-state-model)
10. [Non-functional requirements](#10-non-functional-requirements)
11. [Technical boundaries and architecture direction](#11-technical-boundaries-and-architecture-direction)
12. [Acceptance criteria for the foundational release](#12-acceptance-criteria-for-the-foundational-release)
13. [Delivery roadmap and implementation priorities](#13-delivery-roadmap-and-implementation-priorities)
14. [Product decisions requiring confirmation](#14-product-decisions-requiring-confirmation)
15. [Definition of done for every increment](#15-definition-of-done-for-every-increment)
16. [Product strategy summary](#16-product-strategy-summary)

---

## 1. Executive summary

Lumina Pay is a non-custodial payments platform built on Stellar. It helps individuals, freelancers, merchants, teams, and organizations request, send, receive, distribute, and verify payments through clear workflows backed by Stellar wallets and independently verifiable network transactions.

The product is designed as a platform from the beginning, not as a one-purpose invoice generator. Its shared foundation consists of payment requests, wallet authorization, transaction construction, network-aware submission, settlement verification, receipts, asset identity, and reusable payment records. Different user experiences—personal payments, merchant checkout, team collections, and multi-beneficiary payouts—should be composed from these common capabilities.

The platform must grow in deliberate stages. A broad product vision does not mean implementing every payment feature at once. The first release should deliver a trustworthy end-to-end payment foundation and at least one complete user journey, while establishing clean domain boundaries that allow additional payment journeys to be added without rewriting the core.

Lumina Pay is non-custodial: users retain control of their funds and signing authority. The application must never request or store secret keys or seed phrases.

## 2. Product problem

Stellar provides fast, low-cost value transfer, but users who want to collect or coordinate payments still face fragmented workflows. They may need to create payment instructions, explain asset and network details, share wallet addresses, coordinate multiple recipients, and independently determine whether a payment actually settled.

This creates problems for several user groups:

- Individuals need a simple and safe way to request or make a payment.
- Freelancers need to request payment for work and provide a clear receipt.
- Merchants need a checkout experience that reduces payment mistakes and confirms settlement.
- Teams and organizations need to collect contributions or distribute funds transparently.
- Maintainers and integrators need stable, testable payment primitives rather than tightly coupled one-off flows.

Lumina Pay addresses these needs through a shared payment platform with consistent wallet authorization, asset/network handling, transaction review, settlement verification, and receipts.

## 3. Vision and positioning

**Vision:** Make Stellar a practical payment rail for individuals, businesses, and organizations by making payment creation, authorization, coordination, and verification understandable and dependable.

**Positioning:** A non-custodial Stellar payments platform for requesting, accepting, sending, distributing, and verifying payments.

### Product principles

| # | Principle | Requirement |
| ---: | --- | --- |
| 1 | **Non-custodial by default** | Lumina Pay does not hold user funds or signing secrets. |
| 2 | **User authorization** | A user must review and authorize every transaction through a supported wallet. |
| 3 | **Verifiable outcomes** | Submission is not settlement. Paid/success states require independent network evidence. |
| 4 | **One payment foundation** | Invoice checkout, personal payment requests, collections, and payouts reuse shared domain and transaction services. |
| 5 | **Exact financial logic** | Use integer stroops for native Stellar amounts; never use floating-point arithmetic for money. |
| 6 | **Exact asset identity** | Issued assets are identified by both asset code and issuer. |
| 7 | **Explicit network context** | Testnet and Mainnet must never be silently mixed. |
| 8 | **Progressive delivery** | Build a coherent end-to-end foundation first, then add platform capabilities in measurable increments. |
| 9 | **Recoverable workflows** | Pending, rejected, failed, expired, and verified states must be distinct and understandable. |
| 10 | **Maintainability** | Domain logic, wallet adapters, network clients, UI flows, and verification must have clear boundaries. |

## 4. Target users and jobs to be done

Lumina Pay serves all five groups as first-class product audiences. The initial experience may be phased, but the architecture and product language must not assume the only user is a freelancer or merchant.

| Audience | Primary needs | Job to be done |
| --- | --- | --- |
| **Individuals** | Request money, pay someone, share payment details, and confirm that a transfer arrived. | When I need to send or receive money, I want a clear payment request or checkout flow that helps both parties confirm the recipient, asset, amount, and outcome. |
| **Freelancers and independent professionals** | Create payment requests for work, share them with clients, collect payment, and provide a transaction receipt. | When I finish work or reach a payment milestone, I want to send a professional payment request and know when the client has actually paid. |
| **Merchants and businesses** | Accept customer payments through shareable links or embedded checkout, identify the business destination and asset, and reconcile payment outcomes. | When a customer is ready to pay, I want a predictable checkout experience that reduces mistakes and gives both parties verifiable confirmation. |
| **Teams, communities, DAOs, and organizations** | Collect contributions, request group payments, distribute funds among beneficiaries, and provide transparent records. | When a group needs to collect or distribute funds, I want clear participant, allocation, authorization, and settlement records. |
| **Developers and maintainers** | Understand the domain model, extend payment methods safely, test financial behavior, and support users. | I need reusable, documented payment primitives and clear integration contracts so new product journeys can be added without duplicating critical logic. |

## 5. Product goals and non-goals

### Goals

- Support payment requests that can be shared and reopened.
- Provide a consistent payer experience for reviewing and authorizing payments.
- Support personal, merchant, and organizational payment journeys on a common foundation.
- Handle native XLM and explicitly configured issued assets with exact asset identity.
- Support wallet connection, account/network checks, transaction review, signing, and submission.
- Verify settlement against the correct Stellar network and expected operations.
- Provide transaction references and useful receipts.
- Support multi-recipient allocations and group payment flows with exact financial accounting.
- Establish modular boundaries for future payment methods and integrations.
- Provide maintainers with clear documentation, tests, and release procedures.

### Non-goals for the first release

The following are potential future capabilities and must not be implied as already shipped:

- Custodial wallets, hosted balances, or key management.
- Fiat custody, exchange, or on/off-ramp services.
- Automatic asset conversion or DEX routing.
- Soroban streams, escrow, or revenue-splitter contract writes.
- Recurring billing, subscriptions, credit, lending, or payment financing.
- Refunds, chargebacks, and dispute adjudication.
- Full accounting, payroll, or enterprise ERP functionality.
- Merchant identity verification or regulated financial services.
- Universal wallet compatibility before provider support is validated.

Each major future capability requires a separate product/technical design and security review.

## 6. Platform capability model

The product is organized around reusable capabilities rather than separate implementations for every audience.

| Capability | Description |
| --- | --- |
| **Payment requests** | A payment request describes who should receive funds, the asset and amount, the network, an optional reference/memo, and human-readable context. It may be presented as an invoice, personal request, merchant checkout link, or group contribution request. |
| **Payment authorization and execution** | The payer connects a supported wallet, confirms account and network, reviews the exact transaction, authorizes signing, and submits through the wallet and Stellar network. Lumina Pay does not sign on behalf of the user. |
| **Settlement verification** | The platform independently verifies the transaction and expected payment operations. A successful wallet response or transaction submission response alone must never be treated as proof of payment. |
| **Payment distribution** | The platform supports explicit multi-recipient allocations where the underlying Stellar transaction model can execute them safely and atomically. Allocation rules must be deterministic, auditable, and exact. |
| **Receipts and payment history** | A payment result should expose enough information for the payer and recipient to independently inspect the transaction. Persistent history and merchant reconciliation can be expanded after privacy and storage requirements are defined. |
| **Integration boundaries** | Wallet providers, Stellar SDK transaction construction, Horizon access, future Soroban interactions, and user-facing workflows must remain separable. Adding a new wallet or payment journey should not require duplicating core validation or settlement logic. |

## 7. Functional requirements

Priorities: **P0** = foundational release blocker; **P1** = next platform increment; **P2** = later expansion.

| ID    | Requirement                                                                                                              | Priority |
| ----- | ------------------------------------------------------------------------------------------------------------------------ | -------- |
| FR-01 | Users can create a valid payment request with recipient, network, asset, amount, and optional reference.                 | P0       |
| FR-02 | The platform supports itemized invoice-style requests as one payment-request experience.                                 | P0       |
| FR-03 | Requests can be encoded in bounded, validated, shareable links and safely decoded.                                       | P0       |
| FR-04 | Native XLM and explicitly configured issued assets are supported with exact issuer identity.                             | P0       |
| FR-05 | Amounts and allocations use exact integer stroop arithmetic.                                                             | P0       |
| FR-06 | Payers can inspect recipient, amount, asset, issuer, network, and memo/reference before signing.                         | P0       |
| FR-07 | Wallet connection, account identity, and network are verified before transaction authorization.                          | P0       |
| FR-08 | The transaction is reviewed before wallet signing; no app-managed secret keys are used.                                  | P0       |
| FR-09 | The platform submits the authorized transaction to the matching network.                                                 | P0       |
| FR-10 | Settlement is independently verified against the expected transaction operations.                                        | P0       |
| FR-11 | Submitted, pending, rejected, failed, expired, and verified outcomes are distinct.                                       | P0       |
| FR-12 | A user can access a transaction reference/receipt after verification.                                                    | P0       |
| FR-13 | Multi-recipient allocation is deterministic, exact, and reflected identically in preview, transaction, and verification. | P1       |
| FR-14 | A merchant can present a branded or business-oriented checkout experience.                                               | P1       |
| FR-15 | A group can create a contribution/collection request with participant-level payment references.                          | P1       |
| FR-16 | A team can initiate a multi-beneficiary payout request with explicit allocation review.                                  | P1       |
| FR-17 | Payment records can be exported or reconciled for operational use.                                                       | P1       |
| FR-18 | Additional wallet providers can be added through a stable adapter interface.                                             | P1       |
| FR-19 | Developer-facing integration interfaces are documented and versioned.                                                    | P2       |
| FR-20 | Approved Soroban payment capabilities can be added behind a separately reviewed module.                                  | P2       |
| FR-21 | Fiat anchor integrations and asset conversion can be added after regulatory, provider, and security review.              | P2       |

## 8. Core user journeys

### Journey A — Personal payment request

1. User selects request payment.
2. User enters recipient account, amount, asset, network, and optional note.
3. Platform validates the request and creates a shareable link.
4. Payer opens the link and reviews the payment details.
5. Payer connects a wallet and authorizes the payment.
6. Platform submits and independently verifies settlement.
7. Both parties can inspect the transaction reference.

### Journey B — Freelancer invoice

1. Freelancer creates an invoice with a title, line items, due date, asset, and destination.
2. Platform calculates the total using exact arithmetic.
3. Freelancer shares the invoice link.
4. Client reviews invoice details and connects a wallet.
5. Client authorizes the payment.
6. Platform verifies the expected transfer and exposes a receipt.

### Journey C — Merchant checkout

1. Merchant creates or embeds a payment request.
2. Customer opens checkout and reviews merchant, amount, asset, and network.
3. Customer authorizes payment using a supported wallet.
4. Merchant-facing state remains pending until independent verification.
5. Verified payment is associated with the request and a transaction reference.

### Journey D — Group collection

1. Organizer creates a collection request with target amount and purpose.
2. Participants open the request and make individual payments.
3. Each payment is independently verified and associated with the collection.
4. The organizer can inspect aggregate progress and payment references.

### Journey E — Multi-beneficiary payout

1. Authorized organizer prepares a payout request and beneficiary allocations.
2. Platform validates beneficiaries and exact total allocation.
3. Organizer reviews the complete distribution.
4. Authorized wallet signs and submits the supported atomic transaction.
5. Platform verifies every expected operation before reporting completion.

## 9. Payment lifecycle and state model

| State | Meaning |
| --- | --- |
| **Draft** | Request is being prepared. |
| **Ready** | Request has passed validation and can be shared. |
| **Awaiting payer** | Payer has opened the request. |
| **Awaiting wallet** | Payer has not connected a wallet. |
| **Preflight blocked** | Account, network, balance, trustline, reserve, fee, or recipient conditions prevent payment. |
| **Awaiting approval** | Exact transaction is ready for wallet authorization. |
| **Rejected** | User or wallet declined authorization. |
| **Submitted / pending** | Submission occurred, but final settlement is not yet independently established. |
| **Verified** | Network evidence confirms the expected payment operations. |
| **Failed** | A terminal transaction or validation failure is established. |
| **Expired** | Request policy prevents further payment, if expiry enforcement is enabled. |

> **Critical rule:** No UI, API, or integration may treat submission as verified settlement.

## 10. Non-functional requirements

### Security and custody

- Never request, persist, transmit, or log secret keys or seed phrases.
- Treat user payloads, wallet responses, and network responses as untrusted.
- Validate Stellar StrKeys by version and checksum.
- Apply limits to payload sizes, strings, collections, amounts, and memos.
- Recheck wallet account and network at the signing boundary.
- Never trust a client-provided payment status without network verification.
- Keep Testnet and Mainnet visibly distinct.

### Financial correctness

- Use integer stroops for native Stellar amounts and explicit conversions at protocol boundaries.
- Never use floating-point arithmetic for financial calculations.
- Compare issued assets by both code and issuer.
- Ensure allocations sum exactly to the requested total.
- Use a documented and deterministic remainder policy.
- Verify every expected payment operation.

### Reliability

- Handle Horizon timeouts, rate limits, and temporary failures without falsely reporting success.
- Make pending transactions re-checkable.
- Distinguish not-found, pending, failed, and successful-but-mismatched transactions.
- Bound remote requests and retry behavior.

### Accessibility and usability

- Support keyboard navigation and visible focus.
- Provide clear labels, validation, and actionable errors.
- Do not communicate payment state through color alone.
- Support mobile and desktop transaction review.
- Explain technical failures in understandable language.

### Maintainability

- Keep domain rules and financial calculations independent of UI components.
- Keep wallet providers behind an adapter boundary.
- Keep Horizon/network access injectable and testable.
- Maintain tests for validation, financial arithmetic, signing boundaries, and settlement verification.
- Document setup, supported networks/assets/wallets, limitations, and operational procedures.

## 11. Technical boundaries and architecture direction

The intended logical boundaries are:

| Layer | Responsibilities |
| --- | --- |
| **Product/domain** | Payment requests, invoices, collections, beneficiaries, allocations, and payment lifecycle. |
| **Validation and money** | Address/asset validation, amount parsing, exact arithmetic, payload schema, and allocation rules. |
| **Wallet adapter** | Wallet discovery, connection, account/network state, signing requests, and disconnection. |
| **Transaction** | Classic Stellar transaction construction, fee/reserve checks, XDR handling, and submission. |
| **Network** | Horizon account/asset queries, transaction lookup, and operation verification. |
| **Experience** | Personal request, invoice, checkout, merchant, collection, and payout interfaces. |
| **Future integration modules** | Soroban, anchors, conversion, and other payment rails, each separately scoped. |

The first release may use a client-side/stateless request model. Any server-side persistence must define data ownership, privacy, retention, deletion, authorization, and abuse prevention before implementation.

## 12. Acceptance criteria for the foundational release

The foundational release is acceptable only when:

1. A user can create a valid payment request and share a link.
2. An invoice-style request can be created and paid through the same underlying payment foundation.
3. Invalid destinations, malformed payloads, unsupported assets, invalid memos, and invalid allocations are rejected.
4. Payer sees the correct recipient, amount, asset issuer, network, and reference before signing.
5. Wallet account/network mismatch or account change blocks authorization.
6. Insufficient funds, missing trustline, inactive recipient, and reserve/fee issues produce actionable feedback where detectable.
7. The transaction submitted after wallet signing matches the transaction reviewed by the payer.
8. Wallet rejection never appears as successful payment.
9. Submission without independent verification remains pending.
10. A successful but mismatched transaction is never marked verified.
11. Split allocations, when enabled, conserve the exact amount and match preview, transaction, and verification.
12. Critical financial and protocol paths have automated tests.
13. CI runs typecheck, tests, and production build on supported Node versions.
14. Documentation accurately describes shipped features and unsupported capabilities.
15. At least one complete end-to-end Testnet payment is manually demonstrated and documented before claiming live checkout readiness.

## 13. Delivery roadmap and implementation priorities

The product is broad in direction but delivered through vertical slices. Each phase should result in a usable, testable increment.

### Phase 0 — Product and repository baseline

**Priority: immediate**

- Publish and review this PRD.
- Reconcile README, architecture, backlog, and existing implementation with the PRD.
- Record decisions, constraints, and non-goals.
- Create a requirement-to-test traceability map.
- Identify existing code that can be retained, refactored, or should be deferred.

**Exit condition:** The team can explain what Lumina Pay is, who it serves, what the first release includes, and how success is verified.

### Phase 1 — Shared payment foundation

**Priority: P0**

- Finalize the canonical payment-request and asset models.
- Finalize exact amount parsing, arithmetic, and validation.
- Finalize bounded request encoding/decoding.
- Define network configuration and supported asset catalogue.
- Establish reusable payment lifecycle and error types.
- Add comprehensive tests for domain rules.

**Exit condition:** A valid request can be created, serialized, shared, decoded, and rendered consistently.

### Phase 2 — Wallet-powered payment journey

**Priority: P0**

- Finalize the first supported wallet adapter and its lifecycle.
- Enforce account and network checks.
- Implement transaction preflight and clear failure explanations.
- Review exact transaction details before signing.
- Ensure signed transaction consistency and safe submission.

**Exit condition:** A payer can complete the wallet authorization and submission journey on Testnet without custody of funds by Lumina Pay.

### Phase 3 — Independent settlement and receipts

**Priority: P0**

- Verify transactions and expected operations against the correct network.
- Match recipient, asset issuer, amount, memo/reference, and operation set.
- Implement pending/retry/recovery behavior.
- Provide inspectable transaction references and receipts.

**Exit condition:** The product can reliably distinguish submitted from verified payments and recover from delayed network responses.

### Phase 4 — First audience experiences

**Priority: P1**

- Polish personal payment requests.
- Complete invoice and freelancer experience.
- Deliver merchant checkout presentation.
- Ensure these experiences reuse the shared payment foundation rather than fork payment logic.

**Exit condition:** Individuals, professionals, and merchants can use coherent experiences on top of the same tested primitives.

### Phase 5 — Organization and distribution capabilities

**Priority: P1**

- Add group collection records and participant payment tracking.
- Finalize deterministic split allocation policy.
- Add multi-beneficiary payout review and verification.
- Define roles/authorization requirements before any shared treasury functionality.
- Add export/reconciliation capability where justified.

**Exit condition:** Group collections and supported payouts are auditable, exact, and independently verifiable.

### Phase 6 — Platform integrations and expansion

**Priority: P2**

- Add further wallet providers.
- Evaluate Soroban modules only against verified deployment IDs, contract specs, authorization model, simulations, and end-to-end tests.
- Evaluate anchors, fiat rails, and conversion only after provider, regulatory, and security requirements are understood.
- Publish developer integration contracts and versioning policy.

**Exit condition:** Each extension is independently scoped, reviewed, tested, documented, and does not compromise the core payment foundation.

### Phase 7 — Maintainer and release readiness

**Priority: continuous; formal gate before release**

- Improve accessibility, responsive behavior, onboarding, and troubleshooting.
- Conduct security and financial correctness review.
- Document supported environments and known limitations.
- Record Testnet acceptance evidence.
- Maintain a contributor-friendly roadmap with independently actionable tasks.
- Keep CI and release procedures reproducible.

## 14. Product decisions requiring confirmation

These decisions should be resolved before implementing the affected capability.

| # | Decision | Question to resolve |
| ---: | --- | --- |
| 1 | **Supported assets** | Which exact asset codes and issuer addresses are supported on Testnet and Mainnet? |
| 2 | **Wallet support** | Which wallet is the first officially supported target, and which browser/mobile environments are in scope? |
| 3 | **Merchant identity** | Is a destination account sufficient for the first release, or is a verified business identity/profile required? |
| 4 | **Request expiry** | Does a due date merely inform the payer, or does it prevent payment after expiry? |
| 5 | **Group collections** | Are collections stateless links initially, or do they require persistent server-side records and participant tracking? |
| 6 | **Payout authority** | Who is allowed to create, approve, and sign organization payouts? |
| 7 | **Split policy** | Confirm deterministic remainder allocation and whether classic multi-operation atomic payments are the intended first mechanism. |
| 8 | **Receipts/history** | Is a transaction hash plus request link sufficient initially, or is persistent payment history required? |
| 9 | **Mainnet readiness** | What security, operational, and manual acceptance gates must be met before Mainnet promotion? |
| 10 | **Privacy** | Which request fields may appear in shareable URLs, and which should be minimized or stored separately? |

## 15. Definition of done for every increment

Every increment must:

- Map to one or more requirements in this PRD.
- Deliver a coherent user-visible outcome or a reusable platform capability.
- Include relevant tests and updated documentation.
- Pass typecheck, automated tests, and production build.
- Receive security and financial-correctness review where relevant.
- Preserve clear module boundaries and avoid duplicate payment logic.
- State exactly what was verified and what remains unverified.
- Include a pull request description explaining user value, design choices, trade-offs, and evidence.

## 16. Product strategy summary

Lumina Pay is a broad Stellar payments platform for individuals, freelancers, merchants, and organizations. Its breadth comes from a shared, extensible payment foundation—not from shipping every possible financial feature in the first milestone.

The first priority is to make the complete payment lifecycle dependable: request, review, authorize, submit, verify, and receipt. Subsequent increments expand that foundation into merchant checkout, group collections, and organization payouts. Soroban and external financial integrations remain later, separately reviewed modules.

**The PRD is the product baseline. It is not a commitment to implement every future capability immediately.**