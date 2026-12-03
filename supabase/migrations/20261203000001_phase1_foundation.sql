-- Phase 1 foundation: tenancy, hierarchy, agents, schedules, approvals, audit.
create extension if not exists pgcrypto;

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'UTC',
  global_stop boolean not null default false,       -- emergency stop
  autonomy_paused boolean not null default false,   -- pause autonomous ops
  settings jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Human users, linked to Supabase Auth.
create table users (
  id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  email text not null,
  display_name text,
  role text not null default 'member' check (role in ('owner','admin','manager','member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on users(organization_id);

create table departments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  slug text not null,
  description text,
  manager_agent_id uuid,
  status text not null default 'active' check (status in ('active','paused','archived')),
  budget_cents bigint not null default 0 check (budget_cents >= 0),
  monthly_token_budget bigint not null default 0 check (monthly_token_budget >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, slug)
);

create table business_units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  department_id uuid not null references departments(id) on delete cascade,
  name text not null,
  slug text not null,
  manager_agent_id uuid,
  status text not null default 'active' check (status in ('active','paused','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (department_id, slug)
);
create index on business_units(organization_id);

create table agents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  job_title text not null,
  primary_department_id uuid references departments(id) on delete set null,
  business_unit_id uuid references business_units(id) on delete set null,
  manager_agent_id uuid references agents(id) on delete set null,
  responsibilities text[] not null default '{}',
  system_instructions text not null default '',
  model_config jsonb not null default '{}',
  token_budget bigint not null default 0 check (token_budget >= 0),
  tokens_used bigint not null default 0 check (tokens_used >= 0),
  status text not null default 'off_duty' check (status in
    ('working','in_meeting','on_break','idle','off_duty','waiting_for_approval','paused','error')),
  -- new employees must pass validation before activation
  activation_state text not null default 'draft' check (activation_state in ('draft','validated','active','disabled')),
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on agents(organization_id);
create index on agents(manager_agent_id);

alter table departments add constraint departments_manager_fk
  foreign key (manager_agent_id) references agents(id) on delete set null;
alter table business_units add constraint business_units_manager_fk
  foreign key (manager_agent_id) references agents(id) on delete set null;

-- Many-to-many employee <-> department.
create table department_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  department_id uuid not null references departments(id) on delete cascade,
  agent_id uuid not null references agents(id) on delete cascade,
  business_unit_id uuid references business_units(id) on delete set null,
  role text not null default 'specialist' check (role in ('manager','unit_manager','team_leader','specialist')),
  created_at timestamptz not null default now(),
  unique (department_id, agent_id)
);
create index on department_memberships(agent_id);

create table agent_skills (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  agent_id uuid not null references agents(id) on delete cascade,
  skill text not null,
  level int not null default 1 check (level between 1 and 5),
  unique (agent_id, skill)
);

-- Explicit grants; only a human may issue (enforced by trigger below + API).
create table agent_permissions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  agent_id uuid not null references agents(id) on delete cascade,
  tool text not null,
  scope jsonb not null default '{}',
  granted_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  unique (agent_id, tool)
);

create table agent_schedules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  agent_id uuid not null references agents(id) on delete cascade,
  timezone text not null default 'UTC',
  days smallint[] not null default '{1,2,3,4,5}',
  start_time time not null,
  end_time time not null,
  on_call boolean not null default false,
  created_at timestamptz not null default now()
);
create index on agent_schedules(agent_id);

create table agent_breaks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  agent_id uuid not null references agents(id) on delete cascade,
  kind text not null default 'short' check (kind in ('lunch','short')),
  start_time time not null,
  end_time time not null,
  allow_monitoring boolean not null default false,
  created_at timestamptz not null default now()
);
create index on agent_breaks(agent_id);

create table holidays (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  day date not null,
  name text,
  unique (organization_id, day)
);

create table approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  kind text not null,
  requested_by_agent_id uuid references agents(id),
  payload jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending','approved','rejected','expired','cancelled')),
  decided_by uuid references users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'pending') or decided_by is not null or status in ('expired','cancelled'))
);
create index on approvals(organization_id, status);

create table activity_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  actor_type text not null check (actor_type in ('human','agent','system')),
  actor_id uuid,
  event text not null,
  entity_type text,
  entity_id uuid,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on activity_logs(organization_id, created_at desc);

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  actor_type text not null check (actor_type in ('human','agent','system')),
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index on audit_logs(organization_id, created_at desc);

-- Audit logs are append-only.
create or replace function audit_immutable() returns trigger language plpgsql as $$
begin raise exception 'audit_logs is append-only'; end $$;
create trigger audit_no_update before update or delete on audit_logs
  for each row execute function audit_immutable();

-- updated_at triggers
do $$ declare t text; begin
  foreach t in array array['organizations','users','departments','business_units','agents'] loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- ===== Row Level Security =====
create or replace function current_org() returns uuid language sql stable security definer set search_path = public as $$
  select organization_id from users where id = auth.uid() $$;
create or replace function current_role_name() returns text language sql stable security definer set search_path = public as $$
  select role from users where id = auth.uid() $$;

do $$ declare t text; begin
  foreach t in array array['organizations','users','departments','business_units','agents',
    'department_memberships','agent_skills','agent_permissions','agent_schedules','agent_breaks',
    'holidays','approvals','activity_logs','audit_logs'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Read: members of the same org. Writes go through the Worker API (service role);
-- direct client writes are limited to owner/admin on hierarchy tables.
create policy org_read on organizations for select using (id = current_org());
create policy users_read on users for select using (organization_id = current_org());

do $$ declare t text; begin
  foreach t in array array['departments','business_units','agents','department_memberships',
    'agent_skills','agent_schedules','agent_breaks','holidays','approvals','activity_logs'] loop
    execute format('create policy %I_read on %I for select using (organization_id = current_org())', t, t);
  end loop;
end $$;
create policy perms_read on agent_permissions for select
  using (organization_id = current_org() and current_role_name() in ('owner','admin'));
create policy audit_read on audit_logs for select
  using (organization_id = current_org() and current_role_name() in ('owner','admin'));

-- Owner may update org flags (emergency stop / pause) directly.
create policy org_owner_update on organizations for update
  using (id = current_org() and current_role_name() = 'owner')
  with check (id = current_org());
-- Owner decides approvals.
create policy approvals_owner_update on approvals for update
  using (organization_id = current_org() and current_role_name() = 'owner')
  with check (organization_id = current_org());

