create function waris_core.ready(p boolean,d boolean,r boolean,c boolean)
returns boolean language sql immutable security invoker set search_path = pg_catalog
as $$ select coalesce(p,false) and coalesce(d,false) and coalesce(r,false) and coalesce(c,false) $$;
create function waris_core.permission_decision(effects text[])
returns text language sql immutable security invoker set search_path = pg_catalog
as $$ select case
when effects is null or cardinality(effects)=0 then 'DENY'
when exists(select 1 from unnest(effects) e where e is null or e not in ('ALLOW','HOLD','DENY')) then 'DENY'
when 'DENY'=any(effects) then 'DENY'
when 'HOLD'=any(effects) then 'HOLD'
when 'ALLOW'=any(effects) then 'ALLOW'
else 'DENY' end $$;
create function waris_core.dot_product(a numeric[], b numeric[], actual_unit text, expected_unit text)
returns numeric language plpgsql immutable security invoker set search_path = pg_catalog
as $$
declare answer numeric;
begin
  if a is null or b is null or cardinality(a)=0 or cardinality(a)<>cardinality(b)
    or array_ndims(a)<>1 or array_ndims(b)<>1
    or actual_unit is null or expected_unit is null or btrim(actual_unit)=''
    or actual_unit<>expected_unit then
    raise exception 'Invalid vector shape or unit' using errcode='22023';
  end if;
  if exists(select 1 from unnest(a,b) as v(x,y)
    where x is null or y is null or x not between '-1e100'::numeric and '1e100'::numeric
    or y not between '-1e100'::numeric and '1e100'::numeric) then
    raise exception 'Invalid numeric input' using errcode='22023';
  end if;
  select sum(x*y) into answer from unnest(a,b) as v(x,y);
  return answer;
end $$;
create function waris_core.lookup_memory(p_space text,p_intent text,p_revision integer,p_time_bucket date,p_session uuid,p_as_of timestamptz)
returns setof waris_core.memory language sql stable security invoker set search_path = pg_catalog
as $$
select m.* from waris_core.memory m
where m.space=p_space and m.intent=p_intent and m.revision=p_revision
and m.time_bucket=p_time_bucket and m.recorded_at<=p_as_of
and m.valid_from<=p_as_of and (m.valid_to is null or m.valid_to>p_as_of)
and (m.expires_at is null or m.expires_at>p_as_of)
and m.status in ('VERIFIED','REUSABLE')
and (m.session_id is null or m.session_id=p_session)
and (m.memory_slot<>'M1' or m.session_id=p_session)
order by m.priority desc,m.recorded_at desc,m.record_id
$$;
revoke all on function waris_core.ready(boolean,boolean,boolean,boolean),waris_core.permission_decision(text[]),waris_core.dot_product(numeric[],numeric[],text,text),waris_core.lookup_memory(text,text,integer,date,uuid,timestamptz) from public,anon,authenticated,service_role;
