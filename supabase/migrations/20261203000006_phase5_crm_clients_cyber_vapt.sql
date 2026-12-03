-- Phase 5: External Client Services, CRM, Proposals, Contracts, and Authorized Cybersecurity/VAPT.

create table services (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  slug text not null,
  category text not null,
  description text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, slug)
);

create table clients (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  company_name text not null,
  domain text,
  contact_name text,
  contact_email text,
  industry text,
  status text not null default 'active' check (status in ('onboarding','active','paused','archived')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on clients(organization_id, status);

create table leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  company_name text not null,
  domain text,
  contact_name text,
  contact_email text,
  contact_verified boolean not null default false,
  source_url text,
  segment text not null default 'general',
  score int not null default 0 check (score between 0 and 100),
  stage text not null default 'discovered' check (stage in
    ('discovered','qualified','outreach_pending','contacted','meeting','proposal','won','lost')),
  outreach_approval_id uuid references approvals(id) on delete set null,
  follow_up_at timestamptz,
  client_id uuid references clients(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index leads_dedupe_idx on leads(organization_id, lower(company_name), coalesce(lower(contact_email), ''));
create index on leads(organization_id, stage);

create table proposals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  client_id uuid references clients(id) on delete set null,
  lead_id uuid references leads(id) on delete set null,
  service_id uuid references services(id) on delete set null,
  title text not null,
  amount_cents bigint not null default 0 check (amount_cents >= 0),
  scope_summary text not null default '',
  status text not null default 'draft' check (status in ('draft','pending_approval','approved','sent','accepted','rejected')),
  approval_id uuid references approvals(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on proposals(organization_id, status);

create table contracts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  proposal_id uuid references proposals(id) on delete set null,
  title text not null,
  scope text not null default '',
  value_cents bigint not null default 0 check (value_cents >= 0),
  status text not null default 'draft' check (status in ('draft','signed','active','completed','terminated')),
  signed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on contracts(organization_id, status);

create table security_assessments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  contract_id uuid references contracts(id) on delete set null,
  title text not null,
  assessment_type text not null check (assessment_type in ('vapt','audit','grc','cloud_review','soc')),
  authorization_ref text not null default '',
  target_allowlist text[] not null default '{}',
  exclusion_list text[] not null default '{}',
  window_start timestamptz,
  window_end timestamptz,
  approval_id uuid references approvals(id) on delete set null,
  status text not null default 'draft' check (status in ('draft','authorized','in_progress','qa_review','completed','stopped')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on security_assessments(organization_id, status);

create table findings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  assessment_id uuid not null references security_assessments(id) on delete cascade,
  title text not null,
  severity text not null check (severity in ('critical','high','medium','low','info')),
  target text not null,
  evidence text not null default '',
  remediation text not null default '',
  qa_reviewed boolean not null default false,
  qa_reviewer_agent_id uuid references agents(id) on delete set null,
  status text not null default 'open' check (status in ('open','remediated','accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on findings(assessment_id, severity);

-- updated_at triggers
do $$ declare t text; begin
  foreach t in array array['clients','leads','proposals','contracts','security_assessments','findings'] loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- Row Level Security
do $$ declare t text; begin
  foreach t in array array['services','clients','leads','proposals','contracts','security_assessments','findings'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I_read on %I for select using (organization_id = current_org())', t, t);
  end loop;
end $$;

