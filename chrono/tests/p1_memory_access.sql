\\set ON_ERROR_STOP on
BEGIN;
INSERT INTO auth.users(id) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
INSERT INTO waris_core.memory_access(user_id,space,session_id,can_read) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','p1_test',NULL,true),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','p1_test','11111111-1111-4111-8111-111111111111',true);
INSERT INTO waris_core.memory(space,record_id,revision,intent,memory_slot,record_kind,content,source,evidence_state,status,session_id) VALUES
 ('p1_test','10000000-0000-4000-8000-000000000001',1,'lookup','M5','test','{"value":"global"}','{"url":"https://example.com/global"}','SUPPORTED','VERIFIED',NULL),
 ('p1_test','10000000-0000-4000-8000-000000000002',1,'lookup','M5','test','{"value":"session-a"}','{"url":"https://example.com/a"}','SUPPORTED','VERIFIED','11111111-1111-4111-8111-111111111111'),
 ('p1_test','10000000-0000-4000-8000-000000000003',1,'lookup','M5','test','{"value":"session-b"}','{"url":"https://example.com/b"}','SUPPORTED','VERIFIED','22222222-2222-4222-8222-222222222222'),
 ('p1_test','10000000-0000-4000-8000-000000000004',1,'lookup','M5','test','{"value":"draft"}','{"url":"https://example.com/draft"}','SUPPORTED','DRAFT',NULL),
 ('p1_test','10000000-0000-4000-8000-000000000005',1,'lookup','M4','test','{"value":"validating"}','{"url":"https://example.com/m4"}','SUPPORTED','VALIDATING',NULL);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
DO $$ BEGIN
 IF (SELECT count(*) FROM waris_core.memory WHERE space='p1_test') <> 3 THEN RAISE EXCEPTION 'project scope expected 3'; END IF;
 IF (SELECT count(*) FROM waris_core.memory_access) <> 1 THEN RAISE EXCEPTION 'mapping must be self-only'; END IF;
 IF (SELECT count(*) FROM waris_core.lookup_memory('p1_test','lookup',1,current_date,NULL,now())) <> 1 THEN RAISE EXCEPTION 'global lookup failed'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
DO $$ BEGIN
 IF (SELECT count(*) FROM waris_core.memory WHERE space='p1_test') <> 2 THEN RAISE EXCEPTION 'session scope expected 2'; END IF;
 IF (SELECT count(*) FROM waris_core.memory_access) <> 1 THEN RAISE EXCEPTION 'session mapping must be self-only'; END IF;
 IF (SELECT count(*) FROM waris_core.lookup_memory('p1_test','lookup',1,current_date,'11111111-1111-4111-8111-111111111111',now())) <> 2 THEN RAISE EXCEPTION 'session lookup failed'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true);
DO $$ BEGIN
 IF (SELECT count(*) FROM waris_core.memory WHERE space='p1_test') <> 0 THEN RAISE EXCEPTION 'unmapped user read rows'; END IF;
 IF (SELECT count(*) FROM waris_core.memory_access) <> 0 THEN RAISE EXCEPTION 'unmapped user saw access rows'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_table_privilege('anon','waris_core.memory','SELECT') THEN RAISE EXCEPTION 'anon can select memory'; END IF;
 IF has_table_privilege('anon','waris_core.memory_access','SELECT') THEN RAISE EXCEPTION 'anon can select access map'; END IF;
 IF has_table_privilege('authenticated','waris_core.memory','INSERT') THEN RAISE EXCEPTION 'authenticated can write memory'; END IF;
 IF has_table_privilege('authenticated','waris_core.memory_access','INSERT') THEN RAISE EXCEPTION 'authenticated can write access map'; END IF;
END $$;
ROLLBACK;
SELECT 'PASS: P1 memory authorization — project, session, unmapped, and write-denial cases' AS outcome;
