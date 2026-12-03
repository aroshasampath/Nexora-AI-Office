# Nexora AI Office

Autonomous AI-powered business organization platform built with Next.js, Cloudflare Workers, Supabase PostgreSQL, and the Google Gemini API.

## Current Status
- **Phases 0–6 (Code & Migrations Complete)**:
  - Monorepo (`packages/shared`, `packages/agent-core`, `apps/worker`, `apps/web`).
  - 7 Supabase SQL migrations (`supabase/migrations/`) covering tenancy, hierarchy, schedules, tasks, persistent conversations, 4-layer memory, workflows, meetings, opportunities/ventures, CRM/VAPT, finance, and RLS.
  - Cloudflare Worker control plane API + Cron Trigger (`apps/worker`) with Zod validation, RBAC, Tool Gateway, Gemini runtime (`@google/genai`), and audit logging.
  - Next.js App Router UI (`apps/web`) covering all 17 primary navigation areas (Overview, Live Office, Departments, Employees, Conversations, Meetings, Tasks, Workflows, Opportunities, Business Ventures, CRM, Clients & Security, Finance, Reports, Approvals, Audit Logs, Settings).
  - **Pending Verification**: `npm install`, full workspace `typecheck`, `vitest` test suite (blocked on Windows by Application Control; run via Linux/Docker), and applying migrations to a live Supabase project.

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

