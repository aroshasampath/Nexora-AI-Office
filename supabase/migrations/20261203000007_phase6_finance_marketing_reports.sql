-- Phase 6: Finance & Accounting (Budgets, Invoices, Expenses), Marketing Campaigns, and Reporting.

create table budgets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  scope_type text not null check (scope_type in ('organization','department','venture','project')),
  scope_id uuid,
  period text not null default 'monthly',
  limit_cents bigint not null default 0 check (limit_cents >= 0),
  spent_cents bigint not null default 0 check (spent_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on budgets(organization_id, scope_type);

create table invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  contract_id uuid references contracts(id) on delete set null,
  invoice_number text not null,
  amount_cents bigint not null check (amount_cents >= 0),
  status text not null default 'draft' check (status in ('draft','sent','paid','overdue','void')),
  due_date date,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, invoice_number)
);
create index on invoices(organization_id, status);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  department_id uuid references departments(id) on delete set null,
  venture_id uuid references ventures(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  category text not null,
  description text not null default '',
  amount_cents bigint not null check (amount_cents >= 0),
  status text not null default 'pending_approval' check (status in ('draft','pending_approval','approved','paid','rejected')),
  approval_id uuid references approvals(id) on delete set null,
  incurred_at date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on expenses(organization_id, status);

create table marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  venture_id uuid references ventures(id) on delete set null,
  title text not null,
  channel text not null,
  budget_cents bigint not null default 0 check (budget_cents >= 0),
  status text not null default 'draft' check (status in ('draft','pending_approval','active','paused','completed')),
  approval_id uuid references approvals(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on marketing_campaigns(organization_id, status);

-- updated_at triggers
do $$ declare t text; begin
  foreach t in array array['budgets','invoices','expenses','marketing_campaigns'] loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- Row Level Security
do $$ declare t text; begin
  foreach t in array array['budgets','invoices','expenses','marketing_campaigns'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I_read on %I for select using (organization_id = current_org())', t, t);
  end loop;
end $$;

