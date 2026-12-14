-- Per-organization BYOK (Bring Your Own Key) secrets.
-- RLS is enabled with NO client SELECT/INSERT/UPDATE policies so keys are strictly Worker-only.
create table organization_secrets (
  organization_id uuid primary key references organizations(id) on delete cascade,
  gemini_api_key_enc text,
  gemini_key_last4 text,
  default_model text not null default 'gemini-3.5-flash-lite',
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table organization_secrets enable row level security;

create trigger organization_secrets_updated
  before update on organization_secrets
  for each row execute function set_updated_at();

