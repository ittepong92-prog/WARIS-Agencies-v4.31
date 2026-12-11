-- DRAFT: prepare statements only, for disposable CI. Never run as an exposed client API.
-- Trusted server must resolve stable record UUID and authorize space/principal/session,
-- map the journal's key to the UUID, validate all JSON fields and reconcile uncertain writes.
-- Append-only CAS under normal PostgreSQL unique constraints; no deletion or out-of-band writers.
PREPARE waris_checkpoint_load(text,uuid) AS
SELECT content FROM waris_core.memory
WHERE space=$1 AND record_id=$2 AND memory_slot='M5' AND record_kind='GOAL_JOURNAL'
ORDER BY revision DESC LIMIT 1;

PREPARE waris_checkpoint_cas(text,uuid,integer,jsonb) AS
INSERT INTO waris_core.memory(space,record_id,revision,intent,memory_slot,record_kind,content,status,evidence_state)
SELECT $1,$2,$3+1,'goal-journal','M5','GOAL_JOURNAL',$4,'DRAFT','UNKNOWN'
WHERE $3 BETWEEN 0 AND 2147483645
AND jsonb_typeof($4)='object' AND $4->'version'=to_jsonb($3+1)
AND ($4->>'binding') ~ '^[a-f0-9]{64}$'
AND jsonb_typeof($4->'done')='array' AND jsonb_typeof($4->'pending')='array'
AND coalesce((SELECT max(revision) FROM waris_core.memory WHERE space=$1 AND record_id=$2),0)=$3
AND ($3=0 OR EXISTS (SELECT 1 FROM waris_core.memory WHERE space=$1 AND record_id=$2 AND revision=$3 AND memory_slot='M5' AND record_kind='GOAL_JOURNAL' AND content->>'binding'=$4->>'binding'))
ON CONFLICT(space,record_id,revision) DO NOTHING
RETURNING revision;
