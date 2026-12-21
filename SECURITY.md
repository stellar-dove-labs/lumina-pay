# Security Policy

## Reporting a Vulnerability
Report vulnerabilities (e.g., XSS in decoded payment link payloads, address spoofing, SEP-7 URI injection, SSRF in receipt verification endpoints, or signing mismatches) privately via **Security → Advisories → Report a vulnerability** on `stellar-dove-labs/lumina-pay`.

## Non-Custodial Security Invariants
- Lumina Pay never requests, transmits, or stores private keys or recovery phrases.
- All payment amounts are computed in exact integer stroops (`1 XLM = 10,000,000 stroops`).
- Shared invoice payloads are strictly schema-validated and sanitized before rendering.
- All on-chain receipt verifications cross-check destination address, asset code/issuer, minimum amount, memo, and transaction success status directly against Horizon.
