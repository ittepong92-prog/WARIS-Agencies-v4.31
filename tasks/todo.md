# P1.13 increment 1
- [x] R11: fixed capability risk classification, unknown denied/HOLD (depends baseline; src/aegis.ts + tests/action-approval.test.mjs; small). Verify unknown and known risks.
- [x] R12–13: trusted scope, consent, exact digest and approval expiry/consumption preflight (depends R11; same files; medium). Verify wrong account/session, revoked/expired, changed arguments, missing/consumed receipt and no side effects.
- [ ] Checkpoint: strict compile, focused RED/GREEN and full regression, commit readback and CI. No full R11–13 closure without runtime integration.
- [ ] M5 blocker register: preserve R01–31 and current status with release conditions; M6 evidence separate.
- [ ] R07/R10: evidence sufficiency / M4 offline method review remain open.
- [ ] R14–15: atomic consumption, idempotent writes, recovery and reconciliation remain open; depend on preflight and authorized storage.
- [ ] R16–22: UI and quality; R23–31 * live hold; R05 formula requirements hold.

Local acceptance only: RED exit 1 (missing export); build exit 0; focused 22/22; full 272/272. R11–13 remain PARTIAL for runtime integration. CI and M5 pending at patch creation.
