# P1.13 increment 1 | approval preflight
Base: 018471d372563ee95a8084fcab790d0e24e50cf1; existing Workpack v1.3 / remaining plan v1.3.1. User authorized continuation, offline only.
Contract first: AEGIS trusted-scope approval check for existing NEXUS capabilities and memory-correction draft. No new executable capability, no permission grants, no live calls. Unknown operation HOLD; explicit scoped deny overrides allow. Consent and approval inputs are trusted server-side records, not client claims. Exact argument digest binds account, session, purpose, revision and permission revision. All outputs are preview only; no claim of atomic consumption or durable replay prevention.
Dependencies: baseline → tests → pure preflight → regression → scoped commit → CI evidence → checkpoint. M5 tracking separate from M6 evidence. R05/R10 and live R23–31 remain HOLD. R14/R15 need a real atomic storage/reconciliation contract; no blind retry. R07 evidence sufficiency remains open; no threshold tuning against tiny pilot corpus.
Risk: caller-provided consent/approval could be forged; never expose this helper as an authority endpoint. Stale receipt, changed args, wrong account, missing consent, consumed receipt, unknown risk: deny/HOLD. Rollback: revert scoped commit, no data migration. Verification: tsc -p tsconfig.json; node --test tests/action-approval.test.mjs; node --test tests/*.test.mjs. No live browser or API.

## P1.13 increment 2 | R14–15 offline reservation and recovery
Base: 5f113da8636c3c8c29917e6d5037662a642f1d73. Preserve incomplete items above.
- R14: reserve a reviewed preview once by stable scoped action identity, use existing CAS semantics; same identity with changed binding HOLD; lost receipt HOLD, inspect readback only. Never execute a tool or return execution authority. Trusted atomic adapter required; no live storage integration.
- R15: harden existing pure-echo GoalJournal to reject unknown/dependency-incomplete batches, overlapping writes and reuse after conflict or uncertain receipt. No external side effects or automatic rollback.
- Tests first: focused concurrency, invalid batch, uncertain write, replay, modified approval, storage conflict. Full TypeScript regression after changes. Commit readback and CI separate. Rollback revert scoped commit; no schema change. R07 and R10 remain pending method review; no threshold tuning on tiny synthetic corpus.

## P1.14A | Vertical slice: exact source quotation in local chat (R07/R16)
Base: 15638a159580d1ff6c1ccd6c81f0fcbeaab4c015. Existing M5 tasks and all live gates retained. Scope: local fixture, no new authority, no AI, no persistence. Reuse knowledge.search and assessEvidence; explicit quote mode checks exact case-sensitive substring of current authorized retrieved hits, returns QUOTE_MATCH with source and revision/hash or ABSTAIN. Broad search remains CANDIDATES_ONLY. No claim of factual entailment or full recall. UI displays quote with source and explicit limits, no auto execution. Acceptance: exact match, lexical overlap without match abstains, unauthenticated/foreign origin denied, caller cannot inject source, old search unchanged, HTML/JS served. Tests first, strict build, full regression, commit readback. Browser E2E and representative corpus remain open. Rollback revert the single scoped change; no database migration.

### M4 offline method review (R10; source records revision 1)
- SK01: source receipt/version/conflict and missing evidence checks covered by workpack tests; public retrieval credits and actual multi-provider method not rerun. PARTIAL.
- SK02: core and planning-memory tests cover cycle/missing/cross-space/duplicate IDs, verified dependencies, capacity, scope/revision/permission-specific cache, coalescing, expiry and no privileged fallback. Offline method cases supported by final regression, live runtime unverified.
- SK03: specialists-evidence/workpack tests exercise scoped CI receipts, missing/duplicate assertion groups, wrong counts and failures. Actual CI log check for this commit still pending at patch preparation; no independent reviewer or full supply-chain review. PARTIAL.
- All three remain VALIDATING in M4; do not promote or auto-enable. Review based on exact stored M4 source records and observed local regression, not a fresh Notion version verification.

Efficiency decision: keep candidate search and exact quote verification distinct. Reuse validated hit in same authenticated request rather than hash the entire hit set again. No new package or external provider. Do not tune BM25 based on the tiny pilot.

## P1.14B | Local memory review and task history (R08/R17/R18)
Base: c25eb931b64b8e939c71d0d3537269d824444178. Preserve previous open tasks.
- Slice A: exact authorized memory view and non-admitted correction preview using current revision, source hash and existing candidate/previous bindings. Missing approval stays HOLD; no persistence or authority. Reject stale/unknown IDs and caller-injected policy.
- Slice B: bounded session-local history from actual authenticated orchestrator receipts, no input/output text, no external verification claim; read-only status, no synthetic task completion.
- UI: reuse chat controls for memory view, correction request and status; clear display explicitly does not delete server state. No browser acceptance claim.
- Verify: focused HTTP tests, strict TypeScript, full regression and JS syntax, commit/readback and CI. Rollback: revert scoped patch; no schema change. Live permission enforcement, correction approval/CAS, dependency dashboard and browser E2E remain open.
