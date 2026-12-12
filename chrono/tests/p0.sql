\set ON_ERROR_STOP on
begin;
-- Expected results are hard assertions, not an AI score.
do $$
declare p boolean; d boolean; r boolean; c boolean; n integer:=0;
begin
  foreach p in array array[true,false] loop
  foreach d in array array[true,false] loop
  foreach r in array array[true,false] loop
  foreach c in array array[true,false] loop
    if waris_core.ready(p,d,r,c) is distinct from (p and d and r and c) then raise exception 'readiness failed'; end if;
    n:=n+1;
  end loop; end loop; end loop; end loop;
  if waris_core.ready(true,null,true,true) is distinct from false then raise exception 'readiness null'; end if;
  raise notice 'readiness: %/17',n+1;
  if waris_core.permission_decision(array[]::text[]) is distinct from 'DENY' then raise exception 'default'; end if;
  if waris_core.permission_decision(array['ALLOW']) is distinct from 'ALLOW' then raise exception 'allow'; end if;
  if waris_core.permission_decision(array['ALLOW','HOLD']) is distinct from 'HOLD' then raise exception 'hold'; end if;
  if waris_core.permission_decision(array['ALLOW','HOLD','DENY']) is distinct from 'DENY' then raise exception 'deny'; end if;
  if waris_core.permission_decision(array['ALLOW','INVALID']) is distinct from 'DENY' then raise exception 'invalid'; end if;
  if waris_core.permission_decision(array['ALLOW',null]) is distinct from 'DENY' then raise exception 'null'; end if;
  raise notice 'permission effect combiner: 6/6';
  if waris_core.dot_product(array[2,3]::numeric[],array[10,10]::numeric[],'THB','THB') is distinct from 50::numeric then raise exception 'dot'; end if;
  if waris_core.dot_product(array[0.1,0.2]::numeric[],array[1,1]::numeric[],'THB','THB') is distinct from 0.3::numeric then raise exception 'decimal'; end if;
  begin perform waris_core.dot_product(array[2,3]::numeric[],array[1]::numeric[],'THB','THB'); raise exception 'length accepted'; exception when invalid_parameter_value then null; end;
  begin perform waris_core.dot_product(array[2]::numeric[],array[1]::numeric[],'THB','USD'); raise exception 'unit accepted'; exception when invalid_parameter_value then null; end;
  begin perform waris_core.dot_product(array['Infinity'::numeric],array[1]::numeric[],'THB','THB'); raise exception 'infinity accepted'; exception when invalid_parameter_value then null; end;
  begin perform waris_core.dot_product(array['NaN'::numeric],array[1]::numeric[],'THB','THB'); raise exception 'nan accepted'; exception when invalid_parameter_value then null; end;
  begin perform waris_core.dot_product(array[null]::numeric[],array[1]::numeric[],'THB','THB'); raise exception 'null accepted'; exception when invalid_parameter_value then null; end;
  begin perform waris_core.dot_product(array[]::numeric[],array[]::numeric[],'THB','THB'); raise exception 'empty accepted'; exception when invalid_parameter_value then null; end;
  raise notice 'dot product: 8/8';
end $$;
do $$
declare s text:='ci_'||gen_random_uuid(); t timestamptz:=transaction_timestamp(); sess uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); n integer;
begin
  insert into waris_core.memory(space,intent,revision,time_bucket,memory_slot,record_kind,content,status,valid_from,recorded_at,session_id,expires_at)
  values (s,'lookup',1,current_date,'M3','test','{"ok":true}','VERIFIED',t-interval '1 hour',t,null,null),
  (s,'lookup',2,current_date,'M3','test','{}','VERIFIED',t-interval '1 hour',t,null,null),
  (s,'lookup',1,current_date,'M1','test','{}','VERIFIED',t-interval '1 hour',t,sess,t+interval '1 hour'),
  (s,'lookup',1,current_date,'M1','test','{}','VERIFIED',t-interval '1 hour',t,other,t+interval '1 hour'),
  (s,'lookup',1,current_date,'M1','test','{}','VERIFIED',t-interval '1 hour',t,sess,t-interval '1 minute'),
  (s,'lookup',1,current_date,'M3','test','{}','INVALIDATED',t-interval '1 hour',t,null,null),
  (s,'lookup',1,current_date,'M3','test','{}','DRAFT',t-interval '1 hour',t,null,null),
  (s,'other',1,current_date,'M3','test','{}','VERIFIED',t-interval '1 hour',t,null,null),
  (s,'lookup',1,current_date-1,'M3','test','{}','VERIFIED',t-interval '1 hour',t,null,null),
  (s,'lookup',1,current_date,'M3','test','{}','VERIFIED',t+interval '1 hour',t,null,null);
  select count(*) into n from waris_core.lookup_memory(s,'lookup',1,current_date,sess,t); if n<>2 then raise exception 'lookup exact'; end if;
  select count(*) into n from waris_core.lookup_memory(s,'lookup',1,current_date,null,t); if n<>1 then raise exception 'null session'; end if;
  select count(*) into n from waris_core.lookup_memory(s||'_other','lookup',1,current_date,sess,t); if n<>0 then raise exception 'cross space'; end if;
  select count(*) into n from waris_core.lookup_memory(s,'lookup',2,current_date,sess,t); if n<>1 then raise exception 'revision'; end if;
  select count(*) into n from waris_core.lookup_memory(s,'lookup',1,current_date,sess,t-interval '1 second'); if n<>0 then raise exception 'as of'; end if;
  raise notice 'lookup: 5/5';
end $$;
rollback;
do $$
begin
  if exists(select 1 from waris_core.memory) then raise exception 'test residue'; end if;
  if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='waris_core' and c.relkind='r' and c.relrowsecurity and c.relforcerowsecurity)<>9 then raise exception 'RLS not enforced'; end if;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='waris_core' and not p.prosecdef and not has_function_privilege('anon',p.oid,'EXECUTE') and not has_function_privilege('authenticated',p.oid,'EXECUTE') and not has_function_privilege('service_role',p.oid,'EXECUTE'))<>4 then raise exception 'unsafe function privileges'; end if;
  raise notice 'security/rollback: 3/3';
end $$;
select 'PASS: 39 assertions' as outcome;
