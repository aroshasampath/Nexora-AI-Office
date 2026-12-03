# Nexora AI Office

Autonomous AI-powered business organization platform built with Next.js, Cloudflare Workers, Supabase PostgreSQL, and the Google Gemini API.

## Current Status
- **Phase 0**: Architecture & roadmap complete.
- **Phase 1 (In Progress)**:
  - Monorepo (`packages/shared`, `apps/worker`, `apps/web`).
  - Pure schedule/break evaluator and permission authorization engine (`packages/shared`).
  - Supabase SQL migrations (`supabase/migrations/`) with RLS and append-only `audit_logs`.
  - Cloudflare Worker control plane API (`apps/worker`) with Zod validation, RBAC, audit logging, and emergency stop.
  - Next.js App Router UI (`apps/web`) for Login, Overview, Departments, Employees, and Audit Logs.

## Quick Start (Local)
1. Copy `.env.example` to `apps/web/.env.local` and `apps/worker/.dev.vars`.
2. Apply migrations in `supabase/migrations/` to your Supabase project.
3. Install & typecheck:
   ```bash
   npm install
   npm run typecheck
   ```
4. Run Worker API: `npm --workspace=@nexora/worker run dev`
5. Run Web UI: `npm --workspace=@nexora/web run dev`

## Documentation
- [ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [DATABASE.md](docs/DATABASE.md)
- [SECURITY.md](docs/SECURITY.md)
- [API.md](docs/API.md)
- [AGENT_DESIGN.md](docs/AGENT_DESIGN.md)
- [DEPLOYMENT.md](docs/DEPLOYMENT.md)
- [DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md)

