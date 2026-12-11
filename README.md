# WARIS Agencies v4.31

CHRONO P0: isolated PostgreSQL foundation and regression tests. No live credentials or personal memory.

Development stack: PostgreSQL, strict TypeScript, Node.js. GitHub Actions is the independent execution environment. This repository starts with the SQL baseline; application runtime, authorization, AI gateway and UI are not implemented yet.

Do not apply CI migrations to an existing Supabase database. CI must use disposable PostgreSQL only. Permission effect aggregation is not authorization. Historical lookup is not a current-revision cache. Test results must be established from job logs, not this README.
