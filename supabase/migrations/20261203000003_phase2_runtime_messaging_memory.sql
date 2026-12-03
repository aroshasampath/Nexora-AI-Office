-- Phase 2: Projects, Tasks, Persistent Conversations/Messages, 4-Layer Memory, and Model Usage.

create table projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  department_id uuid references departments(id) on delete set null,
  name text not null,
  description text,
  status text not null default 'active' check (status in ('planned','active','paused','completed','cancelled')),
  budget_cents bigint not null default 0 check (budget_cents >= 0),
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on projects(organization_id, status);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  department_id uuid references departments(id) on delete set null,
  title text not null,
  description text not null default '',
  status text not null default 'backlog' check (status in
    ('backlog','assigned','in_progress','waiting_approval','blocked','review','completed','cancelled','failed')),
  priority_score int not null default 50 check (priority_score between 0 and 100),
  assigned_agent_id uuid references agents(id) on delete set null,
  created_by_agent_id uuid references agents(id) on delete set null,
  created_by_user_id uuid references users(id) on delete set null,
  parent_task_id uuid references tasks(id) on delete set null,
  delegation_depth int not null default 0 check (delegation_depth between 0 and 5),
  deadline_at timestamptz,
  retry_count int not null default 0 check (retry_count >= 0),
  max_retries int not null default 2 check (max_retries >= 0),
  result_summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on tasks(organization_id, status);
create index on tasks(assigned_agent_id, status);

create table task_dependencies (
  task_id uuid not null references tasks(id) on delete cascade,
  depends_on_task_id uuid not null references tasks(id) on delete cascade,
  primary key (task_id, depends_on_task_id),
  check (task_id <> depends_on_task_id)
);

create table conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  kind text not null check (kind in ('direct','department','cross_department','meeting','project')),
  title text not null,
  department_id uuid references departments(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  max_messages int not null default 50 check (max_messages > 0),
  message_count int not null default 0 check (message_count >= 0),
  status text not null default 'active' check (status in ('active','closed','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on conversations(organization_id, created_at desc);

create table conversation_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  conversation_id uuid not null references conversations(id) on delete cascade,
  member_type text not null check (member_type in ('human','agent')),
  user_id uuid references users(id) on delete cascade,
  agent_id uuid references agents(id) on delete cascade,
  joined_at timestamptz not null default now(),
  check ((member_type = 'human' and user_id is not null and agent_id is null)
      or (member_type = 'agent' and agent_id is not null and user_id is null))
);
create index on conversation_members(conversation_id);

create table messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_type text not null check (sender_type in ('human','agent','system')),
  sender_user_id uuid references users(id) on delete set null,
  sender_agent_id uuid references agents(id) on delete set null,
  message_type text not null default 'chat' check (message_type in ('chat','delegation','handover','summary','status','system')),
  content text not null,
  related_task_id uuid references tasks(id) on delete set null,
  related_project_id uuid references projects(id) on delete set null,
  dedupe_hash text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on messages(conversation_id, created_at asc);
create unique index messages_dedupe_idx on messages(conversation_id, dedupe_hash) where dedupe_hash is not null;

-- 4-layer memory: employee, department, organization, project
create table agent_memory (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  layer text not null check (layer in ('employee','department','organization','project')),
  agent_id uuid references agents(id) on delete cascade,
  department_id uuid references departments(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  visibility text not null default 'internal' check (visibility in ('private','department','organization','project')),
  title text not null,
  content text not null,
  source_type text not null default 'agent' check (source_type in ('agent','human','document','meeting','task')),
  source_id uuid,
  version int not null default 1 check (version >= 1),
  search_vec tsvector generated always as (to_tsvector('english', coalesce(title,'') || ' ' || coalesce(content,''))) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on agent_memory(organization_id, layer);
create index agent_memory_search_idx on agent_memory using gin (search_vec);

create table model_usage (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  agent_id uuid references agents(id) on delete set null,
  task_id uuid references tasks(id) on delete set null,
  model text not null,
  input_tokens int not null default 0 check (input_tokens >= 0),
  output_tokens int not null default 0 check (output_tokens >= 0),
  duration_ms int not null default 0 check (duration_ms >= 0),
  status text not null default 'ok' check (status in ('ok','error','budget_exceeded')),
  error_message text,
  created_at timestamptz not null default now()
);
create index on model_usage(organization_id, created_at desc);

-- updated_at triggers
do $$ declare t text; begin
  foreach t in array array['projects','tasks','conversations','agent_memory'] loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- Row Level Security
do $$ declare t text; begin
  foreach t in array array['projects','tasks','task_dependencies','conversations','conversation_members','messages','agent_memory','model_usage'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

do $$ declare t text; begin
  foreach t in array array['projects','tasks','conversations','conversation_members','messages','agent_memory','model_usage'] loop
    execute format('create policy %I_read on %I for select using (organization_id = current_org())', t, t);
  end loop;
end $$;

create policy task_deps_read on task_dependencies for select
  using (exists (select 1 from tasks where tasks.id = task_dependencies.task_id and tasks.organization_id = current_org()));

