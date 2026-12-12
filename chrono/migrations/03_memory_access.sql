CREATE TABLE waris_core.memory_access (
 access_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 space text NOT NULL CHECK (btrim(space) <> ''),
 session_id uuid,
 can_read boolean NOT NULL DEFAULT true,
 valid_from timestamptz NOT NULL DEFAULT now(),
 valid_to timestamptz,
 revoked_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE UNIQUE INDEX memory_access_scope_unique ON waris_core.memory_access(user_id,space,session_id) NULLS NOT DISTINCT WHERE revoked_at IS NULL;
ALTER TABLE waris_core.memory_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE waris_core.memory_access FORCE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA waris_core TO authenticated,service_role;
GRANT SELECT ON waris_core.memory_access TO authenticated;
REVOKE SELECT ON waris_core.memory FROM authenticated,service_role;
GRANT SELECT (space,record_id,revision,intent,time_bucket,recorded_at,memory_slot,record_kind,content,source,evidence_state,status,session_id,priority,confidence,valid_from,valid_to,expires_at) ON waris_core.memory TO authenticated;
GRANT ALL ON waris_core.memory_access TO service_role;
REVOKE ALL ON waris_core.memory_access,waris_core.memory FROM anon,public;
CREATE POLICY memory_access_read_self ON waris_core.memory_access FOR SELECT TO authenticated USING (user_id=(SELECT auth.uid()));
CREATE POLICY memory_read_authorized_scope ON waris_core.memory FOR SELECT TO authenticated USING (
 status='VERIFIED' AND evidence_state='SUPPORTED'
 AND valid_from<=now() AND (valid_to IS NULL OR valid_to>now())
 AND (expires_at IS NULL OR expires_at>now())
 AND EXISTS (SELECT 1 FROM waris_core.memory_access a
  WHERE a.user_id=(SELECT auth.uid()) AND a.space=memory.space AND a.can_read IS TRUE
   AND a.revoked_at IS NULL AND a.valid_from<=now() AND (a.valid_to IS NULL OR a.valid_to>now())
   AND (a.session_id IS NULL OR memory.session_id IS NULL OR a.session_id=memory.session_id))
);
GRANT EXECUTE ON FUNCTION waris_core.lookup_memory(text,text,integer,date,uuid,timestamptz) TO authenticated;
