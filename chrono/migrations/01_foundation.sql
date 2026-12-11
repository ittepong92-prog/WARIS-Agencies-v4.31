-- CI reconstruction of verified foundation; apply only to disposable database.
create schema waris_core;
revoke all on schema waris_core from public,anon,authenticated,service_role;
alter default privileges in schema waris_core revoke all on tables from public,anon,authenticated,service_role;
create table waris_core.memory (
space text not null check (btrim(space) <> ''),
record_id uuid not null default gen_random_uuid(),
revision integer not null default 1 check (revision > 0),
intent text not null check (btrim(intent) <> ''),
time_bucket date not null default current_date,
recorded_at timestamptz not null default now(),
memory_slot text not null check (memory_slot in ('M1','M2','M3','M4','M5','M6')),
record_kind text not null check (btrim(record_kind) <> ''),
content jsonb not null,
source jsonb not null default '{}'::jsonb check (jsonb_typeof(source) = 'object'),
evidence_state text not null default 'UNKNOWN' check (evidence_state in ('SUPPORTED','REFUTED','UNKNOWN','CONFLICTED')),
status text not null default 'DRAFT' check (status in ('DRAFT','VALIDATING','VERIFIED','REUSABLE','INVALIDATED')),session_id uuid,priority integer not null default 0,
confidence numeric check (confidence between 0 and 1),
valid_from timestamptz not null default now(),valid_to timestamptz,expires_at timestamptz,
check (valid_to is null or valid_to > valid_from),
check (memory_slot <> 'M1' or (session_id is not null and expires_at is not null)),
primary key(space,record_id,revision));
alter table waris_core.memory enable row level security;
alter table waris_core.memory force row level security;
create index memory_4d_idx on waris_core.memory(space,intent,revision,time_bucket desc);
create table waris_core.formula (
space text not null check (btrim(space) <> ''),
record_id uuid not null default gen_random_uuid(),
revision integer not null default 1 check (revision > 0),
intent text not null check (btrim(intent) <> ''),
time_bucket date not null default current_date,
recorded_at timestamptz not null default now(),
name text not null check (btrim(name) <> ''),expression text not null check (btrim(expression) <> ''),
input_schema jsonb not null default '{}'::jsonb check (jsonb_typeof(input_schema)='object'),
output_schema jsonb not null default '{}'::jsonb check (jsonb_typeof(output_schema)='object'),
assumptions jsonb not null default '[]'::jsonb check (jsonb_typeof(assumptions)='array'),status text not null default 'DRAFT' check (status in ('DRAFT','VALIDATING','VERIFIED','REUSABLE','INVALIDATED')),
primary key(space,record_id,revision));
alter table waris_core.formula enable row level security;
alter table waris_core.formula force row level security;
create index formula_4d_idx on waris_core.formula(space,intent,revision,time_bucket desc);
create table waris_core.matrix (
space text not null check (btrim(space) <> ''),
record_id uuid not null default gen_random_uuid(),
revision integer not null default 1 check (revision > 0),
intent text not null check (btrim(intent) <> ''),
time_bucket date not null default current_date,
recorded_at timestamptz not null default now(),
name text not null check (btrim(name) <> ''),variables jsonb not null check (jsonb_typeof(variables)='array'),
source_refs jsonb not null default '[]'::jsonb check (jsonb_typeof(source_refs)='array'),schema_version integer not null default 1 check (schema_version>0),
primary key(space,record_id,revision));
alter table waris_core.matrix enable row level security;
alter table waris_core.matrix force row level security;
create index matrix_4d_idx on waris_core.matrix(space,intent,revision,time_bucket desc);
create table waris_core.weight (
space text not null check (btrim(space) <> ''),
record_id uuid not null default gen_random_uuid(),
revision integer not null default 1 check (revision > 0),
intent text not null check (btrim(intent) <> ''),
time_bucket date not null default current_date,
recorded_at timestamptz not null default now(),
matrix_id uuid not null,matrix_revision integer not null,variable_name text not null check (btrim(variable_name)<>''),
value numeric not null check (value>'-Infinity'::numeric and value<'Infinity'::numeric),basis jsonb not null default '{}'::jsonb,
foreign key (space,matrix_id,matrix_revision) references waris_core.matrix(space,record_id,revision),
primary key(space,record_id,revision));
alter table waris_core.weight enable row level security;
alter table waris_core.weight force row level security;
create index weight_4d_idx on waris_core.weight(space,intent,revision,time_bucket desc);
create table waris_core.result (
space text not null check (btrim(space) <> ''),
record_id uuid not null default gen_random_uuid(),
revision integer not null default 1 check (revision > 0),
intent text not null check (btrim(intent) <> ''),
time_bucket date not null default current_date,
recorded_at timestamptz not null default now(),
formula_id uuid not null,formula_revision integer not null,matrix_id uuid,matrix_revision integer,output jsonb not null,
evidence_refs jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence_refs)='array'),status text not null default 'DRAFT' check (status in ('DRAFT','VALIDATING','VERIFIED','REUSABLE','INVALIDATED')),
foreign key (space,formula_id,formula_revision) references waris_core.formula(space,record_id,revision),
foreign key (space,matrix_id,matrix_revision) references waris_core.matrix(space,record_id,revision),check ((matrix_id is null)=(matrix_revision is null)),
primary key(space,record_id,revision));
alter table waris_core.result enable row level security;
alter table waris_core.result force row level security;
create index result_4d_idx on waris_core.result(space,intent,revision,time_bucket desc);
create table waris_core.dependency (
space text not null check (btrim(space) <> ''),
record_id uuid not null default gen_random_uuid(),
revision integer not null default 1 check (revision > 0),
intent text not null check (btrim(intent) <> ''),
time_bucket date not null default current_date,
recorded_at timestamptz not null default now(),
from_id uuid not null,from_revision integer not null,to_id uuid not null,to_revision integer not null,
graph_kind text not null check (graph_kind in ('MEMORY','STATE','LOGIC','DEPENDENCY')),relation_kind text not null check (btrim(relation_kind)<>''),
foreign key (space,from_id,from_revision) references waris_core.memory(space,record_id,revision),
foreign key (space,to_id,to_revision) references waris_core.memory(space,record_id,revision),
check (graph_kind<>'DEPENDENCY' or (from_id,from_revision)<>(to_id,to_revision)),
primary key(space,record_id,revision));
alter table waris_core.dependency enable row level security;
alter table waris_core.dependency force row level security;
create index dependency_4d_idx on waris_core.dependency(space,intent,revision,time_bucket desc);
create table waris_core.policy_constraints (
space text not null check (btrim(space) <> ''),
record_id uuid not null default gen_random_uuid(),
revision integer not null default 1 check (revision > 0),
intent text not null check (btrim(intent) <> ''),
time_bucket date not null default current_date,
recorded_at timestamptz not null default now(),
rule_name text not null check (btrim(rule_name)<>''),principal_ref text not null check (btrim(principal_ref)<>''),resource_ref text not null check (btrim(resource_ref)<>''),action text not null check (btrim(action)<>''),
effect text not null check (effect in ('ALLOW','HOLD','DENY')),conditions jsonb not null default '{}'::jsonb check (jsonb_typeof(conditions)='object'),valid_from timestamptz not null default now(),valid_to timestamptz,enabled boolean not null default false,check (valid_to is null or valid_to>valid_from),
primary key(space,record_id,revision));
alter table waris_core.policy_constraints enable row level security;
alter table waris_core.policy_constraints force row level security;
create index policy_constraints_4d_idx on waris_core.policy_constraints(space,intent,revision,time_bucket desc);
create table waris_core.delta (
space text not null check (btrim(space) <> ''),
record_id uuid not null default gen_random_uuid(),
revision integer not null default 1 check (revision > 0),
intent text not null check (btrim(intent) <> ''),
time_bucket date not null default current_date,
recorded_at timestamptz not null default now(),
memory_id uuid not null,previous_revision integer not null,next_revision integer not null,changes jsonb not null,
foreign key (space,memory_id,previous_revision) references waris_core.memory(space,record_id,revision),foreign key (space,memory_id,next_revision) references waris_core.memory(space,record_id,revision),check (next_revision>previous_revision),
primary key(space,record_id,revision));
alter table waris_core.delta enable row level security;
alter table waris_core.delta force row level security;
create index delta_4d_idx on waris_core.delta(space,intent,revision,time_bucket desc);
create index memory_slot_idx on waris_core.memory(space,memory_slot,intent,time_bucket desc);
create index weight_matrix_fk_idx on waris_core.weight(space,matrix_id,matrix_revision);
create index result_formula_fk_idx on waris_core.result(space,formula_id,formula_revision);
create index result_matrix_fk_idx on waris_core.result(space,matrix_id,matrix_revision);
create index dependency_from_fk_idx on waris_core.dependency(space,from_id,from_revision);
create index dependency_to_fk_idx on waris_core.dependency(space,to_id,to_revision);
create index delta_previous_fk_idx on waris_core.delta(space,memory_id,previous_revision);
create index delta_next_fk_idx on waris_core.delta(space,memory_id,next_revision);
create index policy_lookup_idx on waris_core.policy_constraints(space,principal_ref,resource_ref,action) where enabled;
revoke all on all tables in schema waris_core from public,anon,authenticated,service_role;
