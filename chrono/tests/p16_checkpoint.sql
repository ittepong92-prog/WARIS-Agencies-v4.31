-- Isolated transaction against the disposable CI schema; no grants or live changes.
BEGIN;
\ir ../drafts/p16_checkpoint_cas.sql
EXECUTE waris_checkpoint_cas('p16-ci','d0000000-0000-4000-8000-000000000001',0,'{"version":1,"binding":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","done":[],"pending":["a"]}');
DO $$ BEGIN
IF (SELECT count(*) FROM waris_core.memory WHERE space='p16-ci' AND record_kind='GOAL_JOURNAL')<>1 THEN RAISE EXCEPTION 'initial CAS'; END IF;
END $$;
EXECUTE waris_checkpoint_cas('p16-ci','d0000000-0000-4000-8000-000000000001',0,'{"version":1,"binding":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","done":[],"pending":["b"]}');
DO $$ BEGIN
IF (SELECT content->'pending' FROM waris_core.memory WHERE space='p16-ci' AND revision=1 AND record_kind='GOAL_JOURNAL') IS DISTINCT FROM '["a"]'::jsonb THEN RAISE EXCEPTION 'duplicate CAS changed row'; END IF;
END $$;
EXECUTE waris_checkpoint_cas('p16-ci','d0000000-0000-4000-8000-000000000001',1,'{"version":2,"binding":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","done":["a"],"pending":[]}');
DO $$ BEGIN
IF (SELECT count(*) FROM waris_core.memory WHERE space='p16-ci' AND record_kind='GOAL_JOURNAL')<>2 THEN RAISE EXCEPTION 'append revision'; END IF;
IF (SELECT content->'done' FROM waris_core.memory WHERE space='p16-ci' AND revision=2 AND record_kind='GOAL_JOURNAL') IS DISTINCT FROM '["a"]'::jsonb THEN RAISE EXCEPTION 'readback'; END IF;
END $$;
EXECUTE waris_checkpoint_cas('p16-ci','d0000000-0000-4000-8000-000000000001',2,'{"version":3,"binding":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","done":["a"],"pending":["b"]}');
EXECUTE waris_checkpoint_cas('p16-ci','d0000000-0000-4000-8000-000000000001',2,'{"version":99,"binding":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","done":["a"],"pending":["b"]}');
DO $$ BEGIN
IF EXISTS (SELECT 1 FROM waris_core.memory WHERE space='p16-ci' AND record_kind='GOAL_JOURNAL' AND revision>2) THEN RAISE EXCEPTION 'binding/version conflict'; END IF;
END $$;
EXECUTE waris_checkpoint_cas('p16-other','d0000000-0000-4000-8000-000000000001',0,'{"version":1,"binding":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","done":[],"pending":["other"]}');
DO $$ BEGIN
IF (SELECT count(*) FROM waris_core.memory WHERE space='p16-other' AND record_kind='GOAL_JOURNAL')<>1 OR (SELECT count(*) FROM waris_core.memory WHERE space='p16-ci' AND record_kind='GOAL_JOURNAL')<>2 THEN RAISE EXCEPTION 'separate keys'; END IF;
IF has_table_privilege('anon','waris_core.memory','SELECT') OR has_table_privilege('authenticated','waris_core.memory','SELECT') OR has_table_privilege('service_role','waris_core.memory','SELECT') THEN RAISE EXCEPTION 'unexpected access'; END IF;
END $$;
EXECUTE waris_checkpoint_load('p16-ci','d0000000-0000-4000-8000-000000000001');
DEALLOCATE waris_checkpoint_load;
DEALLOCATE waris_checkpoint_cas;
ROLLBACK;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM waris_core.memory WHERE space IN ('p16-ci','p16-other')) THEN RAISE EXCEPTION 'rollback failed'; END IF; END $$;
\echo PASS: 8 checkpoint assertions
