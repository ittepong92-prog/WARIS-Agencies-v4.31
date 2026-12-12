# P1.8 — Agent workflow and memory engineering (offline)

Status: offline implementation candidate. Base: `b634331517a98d6d6256efa0e374855114518492`. No production connection, dependency installation, migration, or deployment is required for these changes.

## Existing boundaries

The PM compiler remains the single deterministic scheduler. AEGIS authorizes the command and exact `knowledge:<collection>` resource through `runAuthenticatedGoal`; NEXUS registers `knowledge.search`; the existing Orchestrator uses the CHRONO knowledge index and routes it to the Research role label. No new service or autonomous agent. The raw `runGoal` is internal and must not be exposed as a public endpoint.

## Retrieval contract

`Task.command = knowledge.search`; `Task.input` is JSON with exactly `collection`, `query`, `k` (1–10), `maxUnits` (128–32768). Query max 1024 UTF-16 code units. The host injects a trusted, complete collection snapshot (at most 128 records across supplied collections), not a caller-supplied corpus. Each record has `id`, `space`, `collection`, positive `revision`, original `text` (max 4096 UTF-16 units), SHA-256 of UTF-8 text, HTTPS `sourceUri` without URL userinfo, `validFrom`, `validTo`, `expiresAt` (epoch ms or null as applicable), `status`, `evidenceState`, `readers`. Only current latest revision per ID is eligible; a duplicate or invalidated latest version suppresses the old version, even if the latest is inaccessible, future-dated or expired. A real adapter must supply superseding metadata without leaking content and apply authorization before retrieval from storage.

Pre-filter scope, collection, ACL, revision and supported/verified source state; verify SHA-256; normalize only for indexing with NFC/lowercase and `Intl.Segmenter('th')`. The local runtime supports Thai; ICU segmentation is not equivalent to PyThaiNLP and must be evaluated on real workload. Query-time validity is checked before scoring. BM25 uses k1=1.2, b=0.75, eligible-corpus IDF, unique query terms, deterministic ID tie-break. Retain separate provenance for equal content from different record IDs. The index is compiled once per collection per goal and reused, without a shared/global cache. Pack complete hits with id, revision, sourceUri, sha256, text and score within serialized JSON code-unit budget; do not truncate a citation. No match or no full hit fitting the budget => ABSTAIN/BLOCKED; no dependent task is released. No AI or external calls. `VERIFIED` is an internal execution/integrity state, never proof that statements in a document are true.

## Memory admission contract

`evaluateMemoryCandidate` is a callable, non-writing admission helper. It rejects malformed/wrong-scope/hash-mismatched candidates. AGENT-origin, invalidated/refuted/conflicted or unreviewed candidates are held. The trusted caller supplies origin and sensitivity classification, plus a reviewer receipt; `candidateBinding` hashes the canonical record, ACL, validity, classification, principal and permission revision. Receipt must bind that digest and exact source/id/revision, and human approval is required for sensitive or USER-origin candidates. Even a valid receipt yields DRAFT/UNKNOWN with `persisted:false`. No automatic persistence or promotion. This is not a signed approval verifier or a live DB writer; require authenticated reviewers, policy, temporal conflict lookup, revision CAS and reconciliation before a real memory write. Do not ingest model output as trusted fact.

## Test and release gates

Preserve legacy tests; registry expectation explicitly adds the new implemented command. Negative tests cover forged fields, denied collection, ACL and cross-scope prefilter, stale/latest invalidation, conflicting records, tampered hashes, duplicate revisions, bounded context and changed approval metadata. Source contents remain untrusted data, not executable instructions. Tests use synthetic records and trusted test-host callbacks. No actual M4 promotion, real login, real corpus adapter, external retrieval, embedding, paid model or independent human review. For live use also enforce timeouts/cancellation at the port, permission and source validity at release, correct server-side resource mapping, storage RLS, source completeness, no secret-bearing citations, real token budget, deletion/retention, trace and evaluation. No production write here. SQL regression remains unchanged. Roll back by reverting this feature-branch commit rather than rewriting published history.

## Deferred work

Measure Recall@k/MRR/nDCG, p95, ACL leakage and no-answer on a representative Thai golden corpus before dense retrieval, RRF/reranking or vector service. Do not claim a speedup from test count. Existing exact M4 lookup and scheduler remain the first route; natural-language/novel planning remains a controlled hold until real model adapter and eval are approved. HTTP/UI and live integrations remain separate next-stage gates.
