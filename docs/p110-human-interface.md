# P1.10 Human-centered local interface

Baseline: P1.9 `97367e8076158b144f49509e3cc5937b66f324a4`. Scope: offline fixture only. Report 3 lines 36–42, 158–171, 175–203, 300–335 motivate guided input, suggestion-only, correction, feedback and accessible presentation; these are design recommendations, not WARIS user-study results.

## Contract and ownership
- PM `proposeLocalIntent(unknown)` accepts a bounded string (1–1024 UTF-16 units). Only explicit prefixes `ค้นหา`, `ค้น`, `search`, `สะท้อน`, `echo` followed by whitespace or colon and content are recognized. A proposal is `{status:'PROPOSED',mode:'echo'|'search',message,requiresConfirmation:true}`; everything else returns `CLARIFY`. It is not general Thai natural-language understanding.
- POST `/api/chat` adds `mode:'guide'` with existing exactly-two-field JSON request. Existing host, origin, local token, size and concurrency checks run first. Response `{environment:'OFFLINE',...proposal}` or clarification; this branch does not call the orchestrator, create a task, persist memory or invoke a tool. Explicit echo/search use the existing authenticated execution path unchanged. A proposal is not an authorization receipt.
- UI defaults to guide, offers three examples (fill only), permits direct explicit mode, shows editable draft and cancel, and needs a separate user submit to execute. Input remains after failures/clarifications. All displayed messages use textContent. Clear-chat clears DOM conversation, draft, token field and input, not server-side session/revocation or durable memory. No new dependencies or external connections.
- HTML adds labelled controls, role=status, aria-live, keyboard focus styles, minimum 44px controls and responsive example layout. These are accessibility design features, not a WCAG audit. Browser E2E remains unverified; P1.9 browser policy blocked localhost, not retested here.

## Verification and rollback
- RED: `node --test tests/human-interface.test.mjs` before export existed (exit 1, missing export).
- GREEN: `tsc -p tsconfig.json` exit 0; `node --test tests/*.test.mjs` exit 0: 227 pass, 0 fail/skipped/cancelled, including 12 new tests. Scope: unit, HTTP and static HTML checks; no interactive browser or user studies.
- CI must run at new SHA, separately from local evidence. Rollback by reverting P1.10 commit on feature branch; parent remains unchanged. No schema migration.
- Workpack B02/D01/H01/L01 partial. P1.11 task-state prediction, P1.12 memory correction, P1.13 risk/approval/recovery, P1.14 UX/Thai/accessibility evaluation pending. * Live identity/data/M4/provider/connector/E2E/release remain separate gates.
