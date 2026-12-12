CREATE POLICY policy_constraints_read_self ON waris_core.policy_constraints
 FOR SELECT TO authenticated USING (
  principal_ref=(SELECT auth.uid())::text AND enabled IS TRUE
  AND valid_from<=now() AND (valid_to IS NULL OR valid_to>now())
  AND EXISTS (SELECT 1 FROM waris_core.memory_access a
   WHERE a.user_id=(SELECT auth.uid()) AND a.space=policy_constraints.space
    AND a.can_read IS TRUE AND a.revoked_at IS NULL AND a.valid_from<=now()
    AND (a.valid_to IS NULL OR a.valid_to>now())
    AND (a.session_id IS NULL OR a.session_id=(SELECT (auth.jwt()->>'session_id')::uuid))
  )
 );
GRANT SELECT ON waris_core.policy_constraints TO authenticated;
CREATE VIEW public.waris_memory_read WITH (security_invoker=true) AS
 SELECT space,record_id,revision,memory_slot,status,evidence_state,content,source,valid_from,valid_to,expires_at,session_id FROM waris_core.memory;
CREATE VIEW public.waris_policy_read WITH (security_invoker=true) AS
 SELECT space,revision,action,resource_ref,effect,valid_from,valid_to,enabled FROM waris_core.policy_constraints;
CREATE VIEW public.waris_access_self WITH (security_invoker=true) AS
 SELECT space,session_id,can_read,valid_from,valid_to,revoked_at FROM waris_core.memory_access;
REVOKE ALL ON public.waris_memory_read,public.waris_policy_read,public.waris_access_self FROM public,anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT ON public.waris_memory_read,public.waris_policy_read,public.waris_access_self TO authenticated;
CREATE FUNCTION public.waris_session_is_active()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT (SELECT auth.uid()) IS NOT NULL
  AND nullif((SELECT auth.jwt()->>'session_id'),'') IS NOT NULL
  AND EXISTS (SELECT 1 FROM auth.sessions s
   WHERE s.id=(SELECT (auth.jwt()->>'session_id')::uuid) AND s.user_id=(SELECT auth.uid()))
$$;
REVOKE ALL ON FUNCTION public.waris_session_is_active() FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.waris_session_is_active() TO authenticated;
