-- Phase 3: Workflows, Meetings, Employee Templates, Scheduled Operations, Notifications.

create table workflows (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  slug text not null,
  steps jsonb not null default '[]',
  requires_approval boolean not null default false,
  status text not null default 'active' check (status in ('active','paused','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, slug)
);

create table workflow_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  workflow_id uuid not null references workflows(id) on delete cascade,
  status text not null default 'running' check (status in ('running','waiting_approval','completed','failed','cancelled')),
  current_step int not null default 0 check (current_step >= 0),
  state jsonb not null default '{}',
  approval_id uuid references approvals(id) on delete set null,
  retry_count int not null default 0 check (retry_count >= 0),
  max_retries int not null default 2 check (max_retries >= 0),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on workflow_runs(organization_id, status);

create table meetings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  title text not null,
  kind text not null default 'department' check (kind in ('department','cross_department','executive','client')),
  department_id uuid references departments(id) on delete set null,
  conversation_id uuid references conversations(id) on delete set null,
  status text not null default 'scheduled' check (status in ('scheduled','in_progress','completed','cancelled')),
  scheduled_at timestamptz not null default now(),
  summary text,
  action_items jsonb not null default '[]',
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on meetings(organization_id, status);

create table employee_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  job_title text not null,
  default_responsibilities text[] not null default '{}',
  default_instructions text not null default '',
  max_token_budget bigint not null default 100000 check (max_token_budget >= 0),
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);

create table scheduled_operations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  kind text not null check (kind in (
    'daily_planning','market_research','opportunity_discovery','competitor_research',
    'lead_discovery','project_review','quality_check','weekly_report','performance_review'
  )),
  department_id uuid references departments(id) on delete set null,
  interval_minutes int not null default 1440 check (interval_minutes >= 15),
  last_run_at timestamptz,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on scheduled_operations(organization_id, enabled);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid references users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications(organization_id, created_at desc);

-- updated_at triggers
do $$ declare t text; begin
  foreach t in array array['workflows','workflow_runs','meetings','scheduled_operations'] loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- Row Level Security
do $$ declare t text; begin
  foreach t in array array['workflows','workflow_runs','meetings','employee_templates','scheduled_operations','notifications'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I_read on %I for select using (organization_id = current_org())', t, t);
  end loop;
end $$;

