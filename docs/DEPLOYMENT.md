# Deployment — Nexora AI Office

## Environments
- **Worker API (`apps/worker`)**: Cloudflare Workers (`wrangler deploy`). Set secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGIN`) via `wrangler secret put`.
- **Database (`supabase/migrations`)**: Supabase PostgreSQL. Push migrations using Supabase CLI (`supabase db push`) or SQL Editor.
- **Web UI (`apps/web`)**: Next.js App Router. Compatible with Vercel or Cloudflare Workers via `@opennextjs/cloudflare` (check bundle size limits on Cloudflare free tier).

## Node.js Requirement
- Node `>= 22.0.0` is recommended for `@supabase/supabase-js@2.120.0` and `wrangler@4.170.0`.

