# P1.9 local interface and evidence boundary

Baseline: P1.8 `ae160102f6fadaa267503c5defcffefc2832e12b`. Use Master Workpack v1.2 (private ChatGPT Library) and the existing TDD skill. Public repo does not include the private Workpack or raw research. No new dependency or service.

## Run locally
From `runtime/`: `tsc -p tsconfig.json`, then `node server/local.mjs`. Open the printed loopback URL and enter the ephemeral local token shown in the terminal. Stop the process with Ctrl-C. Do not forward the port or share the token. Token expires after one hour. This is a synthetic single-session fixture, not live identity, model or storage. Browser sends only `mode` and `message`; server constructs task/session and exact resource rules. Echo is a deterministic diagnostic; search returns candidate excerpts from a built-in synthetic document. No chat completion or persistent memory.

## Evidence semantics
`CANDIDATES_ONLY`: authorized retrieval candidates, hash checked; not sufficient for factual answers. `QUOTE_MATCH`: literal quote membership in exact source revision/hash, not truth or entailment. `ABSTAIN`: no matching/valid evidence. The helper trusts the current authenticated retrieval boundary and does not independently establish source authority. No claim generation; no live corpus or real model. Preserve P1.8 search contract and distinguish retrieval success from answer acceptance.

## Controls and tests
Loopback only, exact Host and Origin, random bearer credential, JSON shape, 8 KiB body, one active request, no storage of token in UI, textContent rendering, no external resources, CSP and no-store. HTTP request timeouts are not a production-grade distributed cancellation mechanism. No real authentication, production rate limiter, persistence or TLS. Run `node --test tests/*.test.mjs` after compile; HTTP integration uses ephemeral loopback and synthetic data. SQL regression unchanged. Browser E2E separate from HTTP integration. Rollback by reverting this commit on feature branch; no migration or production release.

Local verification: Node v22.16.0 / TypeScript 5.8.3. RED exit 1 (new module absent); build exit 0; full suite 215/215. Chromium navigation attempted but blocked by environment policy (`ERR_BLOCKED_BY_ADMINISTRATOR`); browser E2E not verified. Do not bypass this policy. Test on an authorized local workstation before release.
