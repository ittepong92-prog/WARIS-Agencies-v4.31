# P1.13 increment 1
- [x] R11: fixed capability risk classification, unknown denied/HOLD (depends baseline; src/aegis.ts + tests/action-approval.test.mjs; small). Verify unknown and known risks.
- [x] R12–13: trusted scope, consent, exact digest and approval expiry/consumption preflight (depends R11; same files; medium). Verify wrong account/session, revoked/expired, changed arguments, missing/consumed receipt and no side effects.
- [ ] Checkpoint: strict compile, focused RED/GREEN and full regression, commit readback and CI. No full R11–13 closure without runtime integration.
- [ ] M5 blocker register: preserve R01–31 and current status with release conditions; M6 evidence separate.
- [ ] R07/R10: evidence sufficiency / M4 offline method review remain open.
- [ ] R14–15: atomic consumption, idempotent writes, recovery and reconciliation remain open; depend on preflight and authorized storage.
- [ ] R16–22: UI and quality; R23–31 * live hold; R05 formula requirements hold.

Local acceptance only: RED exit 1 (missing export); build exit 0; focused 22/22; full 272/272. R11–13 remain PARTIAL for runtime integration. CI and M5 pending at patch creation.

## P1.13 increment 2
- [x] R14: offline reservation contract; concurrent duplicate denied; changed binding and uncertain receipt hold (checkpoint.ts, reservation-recovery.test.mjs).
- [x] R15: harden existing journal; reject unknown/unready tasks and prevent retry after uncertain/conflict (same files).
- [ ] Checkpoint: focused RED/GREEN, strict compile, full regression, commit/readback and CI. Live storage and provider proof remain separate.

Local result: strict build exit 0; focused 16/16; full 288/288, no skips. R14/R15 remain PARTIAL for actual durable consumption, external effects, authorized reconciliation, rollback and integration.

## P1.14A | R07/R16 vertical slice
- [x] Exact quote route through existing authenticated retrieval; nonmatch abstains (server/local.mjs, tests/http-evidence.test.mjs).
- [x] Present quote and provenance in existing UI (server/index.html, server/app.js).
- [ ] Strict build, full regression, source readback and CI; browser acceptance separate. No R07/R16 full closure without their remaining gates.

Local acceptance: RED 3 failures for missing route/UI; Thai RED 1 failure for absent fixture; final 293/293, zero failed/skipped, strict build exit 0 and JS syntax checks pass. No browser execution proof. CI and M5 update pending at patch preparation.

## P1.14B
- [x] R08/R17: exact memory view and correction preview, no admission or persistence; stale/unauthorized inputs refused.
- [x] R18: actual bounded internal receipt history; no payload, no external proof.
- [ ] UI controls, strict build, focused RED/GREEN and regression, commit and CI. Browser acceptance separate.

Local acceptance: RED 0/7, exit 1; strict compile and JS syntax exit 0; focused 7/7; regression 300/300, zero failures/skips. HTTP fixture only. CI/readback and M5 update pending. Browser and live correction/permissions/rollback remain open.
