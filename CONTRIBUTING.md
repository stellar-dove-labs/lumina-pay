# Contributing to `lumina-pay`

Thank you for contributing to **Lumina Pay**, maintained by **Stellar Dove Labs**! We welcome open-source engineers participating in the **Stellar Wave Program on Drips Wave**.

## Prerequisites
- **Node.js 20+**
- **npm 10+**

## Local Setup & Verification
```bash
npm install
npm run typecheck
npm test
npm run build
npm run dev
```

## Working on Drips Wave Issues
- Apply for an issue on Drips Wave and wait to be assigned before coding.
- Use exact integer stroop arithmetic (`bigint`) for all financial calculations—never floating-point addition on currency amounts.
- Never store or log user secret keys; Lumina Pay is strictly non-custodial.
- Ensure `npm run typecheck`, `npm test`, and `npm run build` all pass cleanly.
- Reference `Closes #<issue-number>` in your pull request description.
