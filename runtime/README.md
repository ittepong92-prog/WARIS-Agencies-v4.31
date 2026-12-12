# P1 offline core prototype

Strict TypeScript. Build with TypeScript 5.8.3 and run `node --test tests/core.test.mjs` from runtime after `tsc -p tsconfig.json`. No API, database or external tool credentials are used. This prototype implements only a subset of the Shared Task Contract, an in-process scoped policy evaluator using trusted host context, a DAG ready-batch selector, a fixed echo command, and bounded ephemeral memoization. It does not implement trusted authentication, durable state, actual workers, a live SQL adapter, timeout/cancellation for external work, independent runtime verification or an AI gateway. The scheduler consumes externally supplied states; EXECUTED is not VERIFIED. The cache requires a previously authorized read and correct revision identifiers; it is not an authorization boundary. Do not expose these modules directly to untrusted callers.


## WARIS Studio — private conversational AI UI (2026-12-12)

The existing `runtime/server/index.html`, `style.css`, and `app.js` now provide a responsive WARIS Studio workspace with a live AI conversation option, the original task and evidence modes, a last-task receipt panel, and a session-clear action. This is **local-only**, not a hosted/mobile-accessible deployment.

**Manual start (after TypeScript runtime build succeeds):**
1. Use a supported Node.js version and compile `runtime` with the repository's `tsc -p tsconfig.json` build step.
2. Set `OPENAI_API_KEY` securely **in the server process environment** (never in a frontend file, URL, commit, or chat message).
3. Run `node server/local.mjs` inside `runtime`, and open the printed loopback URL on that computer. The generated local access token is printed to the terminal, expires in one hour, and belongs in the private access field.
4. Select **สนทนา AI จริง**. This mode calls OpenAI Responses API with `store:false`, model `gpt-4.1-mini`, bounded output, and the recent in-process conversation. It is **not** the project planning/permission gateway, has no GitHub tool access, and does not write to Supabase/M5.
5. **ล้างข้อความและบริบท AI** clears the server's ephemeral AI history when the authorized reset succeeds; the UI does not claim a successful server reset when the request fails.

The default local server without `OPENAI_API_KEY` returns HTTP 503 to AI-chat requests. The server listens to `127.0.0.1` only, so an iPhone cannot access it directly from another device without an independently reviewed secure deployment. A green standalone chat test is not proof of live mobile, authenticated multi-user, or O1 acceptance.

**Evidence:** `.github/workflows/waris-studio-chat-acceptance.yml` independently checks browser/server syntax and provider/UI contracts. The full CHRONO workflow still has separate Memory/PostgreSQL build issues; do not label O1 complete until they are repaired and independently verified.
