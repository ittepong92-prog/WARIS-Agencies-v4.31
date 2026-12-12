# P1 offline core prototype

Strict TypeScript. Build with TypeScript 5.8.3 and run `node --test tests/core.test.mjs` from runtime after `tsc -p tsconfig.json`. No API, database or external tool credentials are used. This prototype implements only a subset of the Shared Task Contract, an in-process scoped policy evaluator using trusted host context, a DAG ready-batch selector, a fixed echo command, and bounded ephemeral memoization. It does not implement trusted authentication, durable state, actual workers, a live SQL adapter, timeout/cancellation for external work, independent runtime verification or an AI gateway. The scheduler consumes externally supplied states; EXECUTED is not VERIFIED. The cache requires a previously authorized read and correct revision identifiers; it is not an authorization boundary. Do not expose these modules directly to untrusted callers.


## WARIS Studio — private conversational AI UI (2026-12-12)

The existing `runtime/server/index.html`, `style.css`, and `app.js` now provide a responsive WARIS Studio workspace with a live AI conversation option, the original task and evidence modes, a last-task receipt panel, and a session-clear action. This is **local-only**, not a hosted/mobile-accessible deployment.

**Manual start (after TypeScript runtime build succeeds):**
1. Use a supported Node.js version and compile `runtime` with the repository's `tsc -p tsconfig.json` build step.
2. Set `OPENAI_API_KEY` securely **in the server process environment** (never in a frontend file, URL, commit, or chat message).
3. Copy `.env.example` to `.env`, fill only the server-side values you have verified, then run `node --env-file=.env server/local.mjs` inside `runtime` (Node.js 20.6+). Alternatively, export the variables in the server process environment. Open the printed loopback URL on that computer. The generated local access token is printed to the terminal, expires in one hour, and belongs in the private access field.
4. Select **สนทนา AI จริง**. This mode calls OpenAI Responses API with `store:false`, model `gpt-4.1-mini`, bounded output, and the recent in-process conversation. It is **not** the project planning/permission gateway, has no GitHub tool access, and does not write to Supabase/M5.
5. **ล้างข้อความและบริบท AI** clears the server's ephemeral AI history when the authorized reset succeeds; the UI does not claim a successful server reset when the request fails.

The default local server without `OPENAI_API_KEY` returns HTTP 503 to AI-chat requests. The server listens to `127.0.0.1` only, so an iPhone cannot access it directly from another device without an independently reviewed secure deployment. A green standalone chat test is not proof of live mobile, authenticated multi-user, or O1 acceptance.

**Evidence:** `.github/workflows/waris-studio-chat-acceptance.yml` independently checks browser/server syntax and provider/UI contracts. The full CHRONO workflow still has separate Memory/PostgreSQL build issues; do not label O1 complete until they are repaired and independently verified.


## WARIS project adapters — fail-closed server wiring

The local server now calls `createProjectRuntime(process.env)` and passes the returned adapters into the existing `createLocalServer`. Construction makes no network calls. Missing or incomplete settings leave the relevant adapter disabled; the browser cannot provide or override these settings.

Required server-only settings for the existing WARIS Supabase project:
- `WARIS_SUPABASE_URL`
- `WARIS_SUPABASE_PUBLISHABLE_KEY` (publishable/anon key only; never a service-role key)
- `WARIS_PROJECT_SPACE=WARIS-Agencies-v4.31`
- `WARIS_OWNER_USER_ID` (the verified Supabase Auth UUID of the single owner; when unset, all project adapters remain disabled)

Optional read-only GitHub adapter:
- `WARIS_GITHUB_REPOSITORY=ittepong92-prog/WARIS-Agencies-v4.31`
- `WARIS_GITHUB_READ_TOKEN` with the minimum repository Contents/Metadata read permissions required by the GitHub API. No write token is accepted by this adapter's code path.

Optional model planning adapter requires all of:
- `WARIS_OPENAI_API_KEY`
- `WARIS_OPENAI_MODEL`
- `WARIS_OPENAI_COST_APPROVED=true` (explicit server-operator approval)
- `WARIS_OPENAI_BUDGET_USD` and `WARIS_OPENAI_MAX_CALL_USD`
- `WARIS_OPENAI_INPUT_USD_PER_MILLION` and `WARIS_OPENAI_OUTPUT_USD_PER_MILLION` matching the selected model's current standard pricing
- `WARIS_OPENAI_MAX_CALLS` and `WARIS_OPENAI_MAX_OUTPUT_TOKENS`

Before each planning inference, the adapter calls the OpenAI Responses input-token counting endpoint, estimates the worst-case input plus maximum output cost, and reserves against both per-call and in-process budgets. Failed or uncertain reservations deny the model call. Reservations are not refunded after a failed inference. The process-local budget resets when the server restarts; it is not an account-level billing cap. The owner has deferred account-level spend ceiling verification from the implementation critical path. The current code still requires the pricing settings above; this is a known implementation gap, not an additional owner acceptance requirement. Explicit approval and bounded requests remain required. Token counting is documented as free and does not consume normal inference quota: https://help.openai.com/en/articles/4936856-understanding-and-counting-tokens . Pricing must be checked against https://developers.openai.com/api/docs/pricing for the chosen model.

The current deployment is owner-only: `WARIS_OWNER_USER_ID` is mandatory, and the verified JWT subject plus every requested project space must match that owner and configured space. The database `memory_access` table is already designed for future per-user/per-session grants, but additional user mappings and multi-user UI are explicitly deferred. Project execution remains hard-disabled (`executionEnabled: false`). The adapters only enable the existing authenticated memory read, bounded plan proposal and exact-commit GitHub read routes; they do not enable arbitrary writes or autonomous approvals.

**Live database status (2026-12-12):** the connected Supabase project `WARIS` is the private single-owner test target. Migrations `waris_v431_memory_access` and `waris_v431_memory_api_views` are now installed and verified in the migration ledger. The `waris_core.memory_access` table, RLS policies, three `security_invoker` read views, and `public.waris_session_is_active()` RPC exist. Latest direct SQL verification returned one Auth user, zero active sessions and zero memory access mappings. Owner identity must be verified through sign-in before mapping; live M5 reads remain disabled. A simulated authenticated principal without an access mapping returned zero rows from `public.waris_memory_read`. Do not insert a guessed owner UUID. After the owner completes Supabase Auth sign-in, map only the verified owner and test M5 readback plus unmapped-user denial. The security advisor reports one warning because the session-check RPC is a narrowly scoped `SECURITY DEFINER` function; it denies execution to `anon` and checks only the caller's own uid/session.
