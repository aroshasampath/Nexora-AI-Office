-- Phase 4: Internal Business Ventures (Opportunities, Business Plans, Ventures).

create table opportunities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  title text not null,
  category text not null,
  market text not null,
  evidence text not null default '',
  source_urls text[] not null default '{}',
  research_date date not null default current_date,
  customer_segment text not null default '',
  competitors jsonb not null default '[]',
  estimated_startup_cost_cents bigint not null default 0 check (estimated_startup_cost_cents >= 0),
  revenue_assumptions jsonb not null default '{}',
  risks text[] not null default '{}',
  feasibility_score int not null default 0 check (feasibility_score between 0 and 100),
  confidence_level text not null default 'low' check (confidence_level in ('low','medium','high')),
  required_resources text[] not null default '{}',
  recommended_next_steps text[] not null default '{}',
  verified_facts text[] not null default '{}',
  ai_estimates text[] not null default '{}',
  review_status text not null default 'draft' check (review_status in ('draft','researching','submitted','approved','rejected')),
  approval_id uuid references approvals(id) on delete set null,
  created_by_agent_id uuid references agents(id) on delete set null,
  created_by_user_id uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on opportunities(organization_id, review_status);

create table ventures (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  opportunity_id uuid references opportunities(id) on delete set null,
  approval_id uuid references approvals(id) on delete set null,
  name text not null,
  description text not null default '',
  status text not null default 'planning' check (status in ('planning','building','launched','paused','closed')),
  budget_cents bigint not null default 0 check (budget_cents >= 0),
  lead_department_id uuid references departments(id) on delete set null,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on ventures(organization_id, status);

create table business_plans (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  opportunity_id uuid references opportunities(id) on delete cascade,
  venture_id uuid references ventures(id) on delete set null,
  summary text not null,
  startup_cost_cents bigint not null default 0 check (startup_cost_cents >= 0),
  revenue_model text not null default '',
  risk_assessment text not null default '',
  milestones jsonb not null default '[]',
  status text not null default 'draft' check (status in ('draft','submitted','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on business_plans(organization_id, status);

-- updated_at triggers
do $$ declare t text; begin
  foreach t in array array['opportunities','ventures','business_plans'] loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- Row Level Security
do $$ declare t text; begin
  foreach t in array array['opportunities','ventures','business_plans'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I_read on %I for select using (organization_id = current_org())', t, t);
  end loop;
end $$;

