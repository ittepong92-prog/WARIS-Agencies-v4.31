# Active checklist — Accelerated Outcome-Driven Development v1.0
Runtime baseline: 540a53e2383c98d7e29cf6f648812c4d423a17e2. O1 is one real, authorized read-only request; historical checklist below remains intact and is not a second active queue. All R01–R31 remain in M5 with their original open statuses.

- [ ] G0: verify actual authorized account/tenant, real provider credential reference, permitted memory/tool read scopes and test environment. API cost ceiling/quota-cap verification is deferred; this is not blanket authorization for metered calls. Require explicit API-call authorization and valid credentials. Evidence: identity/scope/credential references; no secret values. Block live steps lacking those proofs. Dependencies: none.
- [ ] S1a: use existing identity.ts/chrono.ts and restricted read adapter; validate server-derived scope, revision, validity, source, revocation and denied foreign account. Focused auth/read tests. Depends G0 for live read.
- [ ] S1b: existing local.mjs/app.js UI displays actual authorized memory, provenance and limitation; real HTTP readback; no fixture substitution. Browser acceptance separate. Depends S1a.
- [ ] S2a: existing ai-gateway.ts, goal-contract.ts/pm.ts and provider standard client: bounded actual model plan, typed allowlisted goal; reject invalid/ambiguous output. Enforce request-count, output-token and timeout bounds; record usage when available. API cost ceiling is deferred, not a blocker. Depends G0 + S1a contracts.
- [ ] S2b: wire real plan into existing orchestrator/identity and UI; validate permissions/dependencies; unsupported requests HOLD; no unapproved tool calls. Depends S1b/S2a.
- [ ] S3a: existing nexus.ts/orchestrator.ts/identity.ts: authorized GitHub read of exact commit/ref, verify actual receipt and source, recheck scope before release; handle timeout, revoked session, invalid args, missing evidence. Depends S2b and G0 tool approval.
- [ ] S3b: existing checkpoint.ts/authorized storage adapter where receipt persistence approved: atomic CAS plus exact readback, false-success and lost response tests; reconcile before retry, no external write replay. Depends S1a, S3a contract. If receipt persistence not authorized, report recovery limitation and keep O1 HOLD where durable acceptance required.
- [ ] O1: user sends one natural-language command after setup; real model -> plan -> scoped durable memory read -> genuine tool -> verified cited result in existing UI. Independent expected result; authorized browser/mobile/accessibility checks; all hard gates; final full regression, immutable source/run receipts, comparative measurements when available. Depends S1–S3. No production release implied.
- [ ] Deferred work retains original M5 status and unlock criteria; only resume noncritical work after O1 or if needed for a specific blocker. R05/R29/R31 remain explicitly held pending requirements/approval.

Verification commands for code increments: tsc -p tsconfig.json from runtime, node --test tests/<affected>.test.mjs; full node --test tests/*.test.mjs and isolated SQL workflow for final candidate as applicable. Documentation-only change does not certify runtime or require repeating unchanged runtime tests. No completed outcome asserted by this checklist.

Operating procedure: follow the detailed Execution SOP in tasks/plan.md for each existing G0–O1 item (LOAD → INSPECT → ANALYZE/PLAN → EXECUTE → VERIFY → COMMIT → CHECKPOINT). Record expected/actual, source SHA/revision, raw receipt/exit code, scope, actual resource usage, blocker and independent review where required. No checklist completion, M5 status change or new authorization is implied by this documentation elaboration.

## Mission execution checkpoint
- S2a PARTIAL: provider adapter and bounded planning implemented; real smoke run 48923570685 returned WARIS_OK, not a live typed plan. Runtime quota authorization remains required.
- S2b PARTIAL: authenticated echo execution passed CI run 48925814446 at c425b84ea471a0327c8160199c345659db5749f0. Project-plan HTTP route and chat selector added at 6d77e437dd8f1b8458b766691bda3984b173f710; CI and browser acceptance pending. Route is plan-only, requires trusted host configuration.
- S3b PARTIAL: CAS readback checks passed CI run 48925671470; durable storage adapter not verified.
- G0/S1 HUMAN_REQUIRED: authorized runtime identity, scoped memory read credential and quota ceiling not confirmed. No live memory or tool calls enabled.
- Next: finish scoped memory adapter and trusted host configuration, then exact GitHub read capability and O1 acceptance. Preserve M5 register until authorized update.


## Latest execution checkpoint — 2026-12-12 (after owner-only schema setup)
- Branch HEAD before this checkpoint: 9074e9099d9d4110de0bea9b31c4d3b26c6f20df.
- Timeout defect reproduced in CI at b2a45af0f522c4caa857b9539b90c1cd35602e05: runtime suite 361 pass / 1 fail; response-body parsing outlived the cleared timeout.
- Fixed in b0b4f360f7bda47b00eecd4a76cbb37e38f5a384; final output newline handling corrected in 9074e9099d9d4110de0bea9b31c4d3b26c6f20df.
- CI run 48934327866 on HEAD 9074e9099d9d4110de0bea9b31c4d3b26c6f20df: Runtime 362/362 pass, 0 failed, 0 skipped; PostgreSQL job SUCCESS. URL: https://github.com/ittepong92-prog/WARIS-Agencies-v4.31/actions/runs/48934327866
- Supabase project WARIS (xqnocnckcvhkfsrlisiu) received migrations 20261212050712 waris_v431_memory_access and 20261212050724 waris_v431_memory_api_views; both apply calls returned success and migration ledger readback lists both.
- Live schema readback confirms waris_core.memory_access, three public read views, and public.waris_session_is_active() exist; M5 row count remains 5 and total memory rows 23. No Auth users or sessions exist (0/0); no owner access mapping was inserted.
- RLS negative check: simulated authenticated principal without a mapping reads 0 rows from public.waris_memory_read. Security advisor reports one warning for the intentionally narrow SECURITY DEFINER session RPC; execute is denied to anon and granted only to authenticated, and the function checks the caller's own uid/session. Review before broadening access.
- S1 schema groundwork is IMPLEMENTED; live S1 memory read remains BLOCKED until the owner completes Supabase Auth sign-in and a verified owner UUID/session exists. Do not seed a guessed identity. Provider quota/cost ceiling and GitHub runtime credential remain unverified; live S2/S3 and O1 remain open.
- Next action: complete owner Auth sign-in, verify the resulting user/session IDs from Supabase, create only that owner's memory_access mapping, then test M5 readback under the owner's JWT and denial for an unmapped identity. In parallel, continue offline timeout/recovery and exact-commit GitHub-read hardening; no paid model call until provider budget approval is verified.

---

# Historical checklist (preserved; see M5 for current status)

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

## Latest verified increment — 2026-12-12
- S2b implementation increment: added a separate `/api/project-run` path in the existing local server and existing chat selector. It requires trusted-host `planningAccess.executionEnabled === true`, uses `planAndRunAuthenticatedGoal`, and remains fail-closed unless the trusted host explicitly opts in. Current executor accepts pure `echo` only; all non-echo/live tools remain HOLD. This is not general autonomous execution.
- Added HTTP tests for disabled-by-default behavior, rejection of the local fixture token before provider invocation, and a full authenticated plan → resource-policy check → existing orchestrator → VERIFIED echo result using test-only injected dependencies.
- Candidate commit: `48433ee36a17cc9e83e0872e36041f08d1ac9a12`; prior implementation commit: `ac0650c843d7c370f1378b582ffd932e9d61d7b5`.
- CI run 47: https://github.com/ittepong92-prog/WARIS-Agencies-v4.31/actions/runs/48928565941 — Runtime job SUCCESS; 329 tests passed, 0 failed, 0 skipped; PostgreSQL job SUCCESS. These are CI fixture/integration tests, not live provider, live M5, or external GitHub runtime acceptance.
- G0/S1 remain HUMAN_REQUIRED: no verified production runtime identity/session adapter, M5 backing schema/RLS contract, provider quota/cost ceiling, or trusted host config. No paid API call was made. S3 GitHub route has exact-commit authorization code and tests but no live Runtime credential receipt. O1 remains open.

- Security increment: `createOpenAIProvider` now validates the planning envelope and sends trusted planning instructions/scope in a developer message, with the natural-language request isolated in a separate user message; JSON-object output mode enabled; malformed envelopes fail before dispatch. Test includes an instruction-override attempt and verifies it remains in the user message.
- False-success correction: `planAndRunAuthenticatedGoal` now returns `HOLD` unless every orchestrator task is `VERIFIED`; added a session-policy-change regression test proving a blocked task is not reported as executed.
- Latest verified code candidate: `6442e83b99a6421933c44db0c5c00f4ef50d0773`. CI run 49: https://github.com/ittepong92-prog/WARIS-Agencies-v4.31/actions/runs/48928918240 — Runtime SUCCESS, 332/332 tests, 0 failures, 0 skipped; PostgreSQL SUCCESS. Runtime tests are offline/test-fixture integration; no live provider call, quota, M5 read, or deployed server was exercised.
- Branch remains development-only. O1 is NOT ACCEPTED. G0/S1 live configuration and independent reviewer remain outstanding.

## Latest verified increment — 2026-12-12 (S1 adapter hardening)
- Supabase runtime and memory adapter now use Web APIs for base64url decoding and SHA-256 permission revision; Node-only Buffer/createHash dependencies removed from runtime path.
- Memory table access narrowed to explicit authenticated SELECT columns; public RLS views remain the read boundary.
- UI copy now explicitly states that Offline examples are not AI output and clearing the visible chat does not delete persistent database records.
- Corrected the psql stop-on-error directive in the isolated P1 memory authorization test.
- Commits: `91930b686361023218bafa3ebb0d7029fc62e65b`, `d1ca97467a49d364742be3de78dd3c05c729fbca`, `cd9f9f5b545d830a6f34677ebf31135ed9dc9455`, `111a3fd1bec7d933f3b540ba08d305eceada5a7c`, `5e371a446eae9925790f4cea483ec54a5b08f17f`.
- Final CI run 48931792492: SUCCESS. Runtime: 355/355 tests, 0 failures, 0 skipped; strict TypeScript compile passed. PostgreSQL: 39 foundation assertions, 8 checkpoint assertions, and P1 project/session/unmapped/write-denial authorization test passed; exit code 0.
- This closes the current offline adapter/SQL/UI increment only. It does not close live S1, S2 or S3: G0 still requires verified account/tenant, live Supabase runtime identity/session, scoped memory credential, approved provider quota/cost ceiling and trusted host configuration. No live memory read, live model call, or real GitHub tool call is claimed. O1 remains NOT ACCEPTED.
- Next executable step: obtain/verify the G0 host configuration and permissions; until then, keep live integrations fail-closed and continue only offline code/tests that do not presume credentials or quota.


## Latest verified increment — project adapter wiring (2026-12-12)
- Added `runtime/server/project-runtime.mjs` to assemble the existing Supabase identity/memory adapter, bounded OpenAI planning gateway and exact-commit GitHub read adapter from trusted server environment only; no credential is read from browser input and construction makes no network calls.
- Wired the adapter factory into the existing `runtime/server/local.mjs` startup. Project execution remains disabled by default.
- Planning requires explicit `WARIS_OPENAI_COST_APPROVED=true`, selected-model input/output price rates, per-call and process budget ceilings, max calls and max output tokens. Before inference it requests exact input-token count from the free Responses token-count endpoint and reserves worst-case output cost. This budget is process-local and resets on restart; it is not an account-level billing cap.
- Added five bootstrap tests: missing config disabled, Supabase-only scope, full adapter assembly, explicit cost approval/pricing requirements, invalid repo/URL fail-closed.
- CI run 48932722457: SUCCESS; Runtime 360/360, zero failures; PostgreSQL job SUCCESS. URL: https://github.com/ittepong92-prog/WARIS-Agencies-v4.31/actions/runs/48932722457
- Live Supabase read-only inspection: project `WARIS` (`xqnocnckcvhkfsrlisiu`) is ACTIVE_HEALTHY on the organization's Free plan; distinct from the separately named `sasja-production` project. Database has 23 memory revisions in one space: M4=3 VALIDATING, M5=5 VERIFIED/SUPPORTED, M6=15 VERIFIED/SUPPORTED. Latest M5 register is `930eede0-28b9-17b2-4871-33dd22a20657@5` in `WARIS-Agencies-v4.31`.
- Live schema is not ready for adapter access: migration ledger contains only `waris_v431_chrono_foundation` and `waris_v431_chrono_functions_p0`; `waris_core.memory_access`, public `waris_memory_read/waris_access_self/waris_policy_read` views and `public.waris_session_is_active()` are absent; no RLS policies are installed in `waris_core` or `public`. Existing memory table has RLS enabled and currently denies client reads by default. No rows or schema were modified.
- G0 is PARTIAL: existing account/project and Free plan are verified; non-production designation, authenticated user/session mapping, provider account quota and hard account-level spend limit remain UNKNOWN. Do not apply migrations 03/04 until the project is explicitly confirmed as the non-production test target. Do not call the model until the account-level cap and approved spend ceiling are independently confirmed.
- S1 code is wired but live read is BLOCKED by absent database migrations and no verified user-to-space membership. S2 cost-gated adapter is wired but live inference is BLOCKED by missing provider approval/credential/quota proof. S3 exact-commit reader is wired but live call is BLOCKED by missing authenticated project policy and GitHub runtime credential. O1 remains NOT ACCEPTED.
- Next: verify the WARIS project is the intended non-production test database; if confirmed, apply the already-reviewed migrations 03/04 and seed only the confirmed owner-to-space access mapping, then verify M5 readback under that user's JWT and denial for an unmapped user. In parallel, obtain provider account-level spend cap/credential reference and minimum-scope GitHub read token through trusted server environment. No secret values in repository or chat.


- G0 identity check addendum: read-only SQL on the connected `WARIS` project returned `auth_user_count=0`, `auth_session_count=0`, and `repository_owner_account_exists=false`. No authenticated principal or session exists in this database yet; do not seed `memory_access` or policy grants against a guessed user. HUMAN_REQUIRED: create/sign in the intended owner through the project's approved Supabase Auth flow, then capture only the resulting verified user/session identity in trusted server configuration. Do not send passwords, refresh tokens or access tokens in chat.
- Added `runtime/.env.example` with the exact non-secret environment names and empty credential fields; repository `.gitignore` already excludes `.env` and re-allows only `.env.example`.

## Latest verified increment — owner-only private deployment (2026-12-12)
- Owner-only mode is now enforced at the project-runtime boundary: `WARIS_OWNER_USER_ID` must be a valid Supabase Auth UUID; missing/invalid owner disables Supabase, GitHub and OpenAI project adapters. JWT subject and requested project space are checked before session access.
- Future multi-user readiness is retained in the existing user/session-scoped `waris_core.memory_access` schema; no multi-user onboarding or UI is enabled in this phase. Only one owner mapping should be created after the owner Auth UUID exists.
- Updated `runtime/.env.example` and `runtime/README.md` to document the owner setting and deferred multi-user boundary.
- Added regression assertions for missing owner, non-owner principal, and wrong project space. CI run 48933393790 is pending at checkpoint creation; do not claim these latest tests passed until Actions finishes.
- Live Supabase WARIS still has zero Auth users and zero sessions. The owner UUID cannot be truthfully populated yet. Existing M5 data remains present; no schema/data writes were made. The already-observed missing migrations 03/04 remain the live memory blocker.
- Next: complete CI run 48933393790; then create the owner's Supabase Auth identity through the approved account sign-in flow, apply the reviewed memory-access migrations only after explicit confirmation that WARIS is the intended private test database, create one owner mapping, and verify M5 readback plus unmapped-user denial. Multi-user activation remains deferred.


- Owner-only regression verification: CI run 48933393790 SUCCESS; Runtime 361/361 PASS, 0 failures; PostgreSQL job PASS. Run URL: https://github.com/ittepong92-prog/WARIS-Agencies-v4.31/actions/runs/48933393790
- The latest owner-mode code is committed on `feature/waris-v431-p1`; owner UUID remains intentionally unset because Supabase WARIS currently has zero Auth users. No live database changes, no model calls, and no live GitHub tool call were made.


## Checkpoint recovery increment — 2026-12-12
- Reproduced interrupted-journal restart failure: CI run 48936046090 failed with `checkpoint pending reconciliation` when reopening a journal whose batch was left pending after an uncertain write. This confirms the old behavior blocked explicit recovery.
- Added `GoalJournal.reopenPending(port, goal, scope)` as a separate, explicit recovery entrypoint. Normal `GoalJournal.open()` continues to fail closed on pending state; no task is replayed automatically. The recovery entrypoint validates the original binding, task IDs and dependency closure, exposes the pending IDs, and permits caller-supplied verified completion through the existing CAS + readback `finish()` path.
- Added regression test that persists a pending batch, recreates the journal, reopens through the explicit reconciliation entrypoint, completes only the pending task, and verifies durable readback.
- Runtime CI run 48936198269: 363/363 pass, 0 fail, 0 skipped; PostgreSQL job SUCCESS. URL: https://github.com/ittepong92-prog/WARIS-Agencies-v4.31/actions/runs/48936198269
- Commits: `beed37b` RED regression; `9755c20` explicit recovery API; `47f86f5` recovery regression test. Branch HEAD at verification: `47f86f561f0f5bdd126f1a84f8a2fe6ebb184b23`.
- Scope limitation: this fixes journal-level restart/reconciliation for pure echo goals only. It does not prove durable production storage, external tool recovery, or full Orchestrator/UI end-to-end behavior. Caller must independently verify a pending task's outcome before passing its ID to `finish()`; uncertain external effects remain HOLD and must not be replayed.

## Execution checkpoint — GitHub read/recovery hardening (2026-12-12)
- Branch candidate: b57aa20e555464525dffc05817273ef9ed6a01e1.
- Runtime regression: 370/370 pass, 0 failed, 0 skipped; PostgreSQL CI job SUCCESS. Run: https://github.com/ittepong92-prog/WARIS-Agencies-v4.31/actions/runs/48937482874
- Added pending-reconciliation negative tests: incomplete evidence leaves the journal pending; changed permission revision prevents verifier invocation; non-pure commands are rejected before checkpoint writes.
- GitHub commit reader now enforces response byte limit while streaming and cancels the reader on timeout/caller abort. Tests cover oversized streams and stalled response timeout.
- Verified CI run 48937482874 on exact candidate SHA b57aa20e555464525dffc05817273ef9ed6a01e1. Earlier intermediate CI failures were corrected; do not treat those failed runs as candidate acceptance.
- This is offline/code-level evidence only. Live GitHub adapter, Supabase owner memory, provider budget/receipt and O1 remain unverified/HOLD as above. No M5 status promotion.
- Next: wire exact GitHub read through the existing authorized orchestration/evidence path with focused tests; then strengthen live adapter integration. Browser/UI acceptance is deferred per current user instruction.

## Live-state correction — Supabase WARIS (read-only verification, 2026-12-12)
- Direct Supabase project inspection: project ID `xqnocnckcvhkfsrlisiu`, status `ACTIVE_HEALTHY`; schema inventory confirms `waris_core.memory_access` and public views `waris_access_self`, `waris_memory_read`, `waris_policy_read` exist. This supersedes the older handoff note that said these objects were absent.
- Read-only SQL result: WARIS-named migration count=4; `waris_core.memory_access` RLS policy count=1; memory_access rows=0; VERIFIED rows in `WARIS-Agencies-v4.31`=20; Auth users=1; Auth sessions=0.
- No DB rows/schema were changed. Since no active Auth session and no access mapping exist, live scoped memory read remains BLOCKED. Do not seed an access mapping or set `WARIS_OWNER_USER_ID` based only on user count; the intended owner identity must be explicitly verified through the approved sign-in flow and the user must establish a live session.
- The prior checkpoint statements “Auth users=0”, “memory_access absent”, and “views absent” are stale and must not be repeated as current state. Preserve them as historical observations only.
- G0 still lacks verified active owner session, mapping, runtime credential reference and account-level provider budget evidence. Live AI and GitHub calls remain disabled until their own credentials/scope are confirmed.


## Owner scope update — API cost ceiling deferred (2026-12-12)
- Owner instruction: remove API spend ceiling/quota-cap verification from the current critical path. Do not wait for a configured USD ceiling to continue implementation or offline verification.
- This does not authorize unapproved metered calls. A real API call still requires explicit authorization for that call path and a valid trusted server credential. Preserve bounded request count, output tokens, timeout, and usage reporting; report cost as UNKNOWN if provider usage/pricing data is unavailable.
- Continue S1 identity/memory and S3 GitHub work independently; do not re-open the cost-ceiling gate unless the owner asks.


## Owner-approved single-user scope
- Prioritize one owner account, conversational requests, scoped memory, GitHub tools, planning, evidence and recovery. Defer multi-user onboarding, billing features and additional UI design.
- Direct SQL verification: auth users=1, active sessions=0, memory_access mappings=0. Owner sign-in and verified identity mapping remain required; do not infer identity from count or bypass authorization.
- Continue offline implementation independently of live authentication blockers. No runtime acceptance claimed.
