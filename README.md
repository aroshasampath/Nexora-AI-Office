# Nexora AI Office

**Autonomous AI-Powered Business Organization Platform**

Nexora AI Office is a persistent, cloud-first AI business organization controlled by a human Owner. It models a structured company with departments, business units, AI employees with schedules and breaks, persistent inter-agent communication, 4-layer memory, workflows, internal business ventures, CRM/client acquisition, authorized cybersecurity/VAPT operations, financial governance, and full auditability.

---

## Architecture Overview

| Layer | Technology | Purpose |
|---|---|---|
| **Web Control Center** | Next.js (App Router), React, TypeScript | Owner & executive UI across 17 operational areas |
| **Control Plane & Runtime** | Cloudflare Workers, TypeScript, Cron Triggers | REST API, RBAC, Tool Gateway, Agent Runtime, Scheduled Ticks |
| **AI Engine** | Google Gemini API (`@google/genai`) | Function calling, structured outputs, configurable per-agent models |
| **Database & Auth** | Supabase PostgreSQL, Auth, RLS | Multi-tenant persistence, Row Level Security, append-only audit logs |
| **Shared Core** | `@nexora/shared`, `@nexora/agent-core` | Schedule/break evaluator, permission engine, limits, prompt-injection defense |

---

## Repository Structure

```text
Nexora-AI-Office/
├─ apps/
│  ├─ web/                     # Next.js App Router frontend
│  └─ worker/                  # Cloudflare Worker API, Cron Trigger & domain stores/routes
├─ packages/
│  ├─ shared/                  # Pure schedule/break evaluator & RBAC permission engine
│  └─ agent-core/              # Gemini client, Tool Gateway, runtime loop, limits & guards
├─ supabase/
│  └─ migrations/              # 7 ordered SQL migrations with RLS & triggers
├─ docs/                       # Detailed architecture, DB, security, API & roadmap docs
├─ .env.example                # Placeholder environment template
└─ package.json                # npm workspaces root
```

---

## Implemented Capabilities (Phases 0–6)

1. **Organization & Hierarchy (`20261203000001`, `20261203000002`)**
   - Multi-tenant `organizations`, `users`, `departments`, `business_units`, `department_memberships`.
   - Owner bootstrap seeds 10 core departments and 8 Cybersecurity business units as editable data.
   - Configurable shifts, lunch/short breaks, holidays, and Global Emergency Stop.

2. **Agent Runtime, Messaging & 4-Layer Memory (`20261203000003`)**
   - Google Gemini integration (`@google/genai`) with per-agent `model_config` and `token_budget`.
   - Tool Gateway enforcing human-granted permissions, argument validation, and Owner approval gates.
   - Persistent `conversations` & `messages` (direct, department, cross-department, meeting, project) with `max_messages` and `dedupe_hash` loop/duplicate guards.
   - `projects`, `tasks`, `task_dependencies` with bounded delegation depth.
   - 4-layer `agent_memory` (`employee`, `department`, `organization`, `project`) with PostgreSQL full-text search.

3. **Workflows, Meetings & Autonomous Operations (`20261203000004`)**
   - `workflows` & `workflow_runs` with automatic pause (`waiting_approval`) and Owner approval resume.
   - `meetings` with summaries, action items converted to tasks, and memory recording.
   - Dynamic employee proposals from approved `employee_templates` (`draft` → validation → activation).
   - Cloudflare Cron Trigger (`*/15 * * * *`) updating agent schedules/breaks without idle LLM calls, queuing due `scheduled_operations`, and retrying/escalating failed tasks.

4. **Internal Business Ventures (`20261203000005`)**
   - `opportunities` separating `verified_facts` & `source_urls` from `ai_estimates`.
   - Evidence-required submission for Owner investment approval.
   - `business_plans` and approval-gated `ventures`.

5. **CRM, Client Acquisition & Authorized VAPT (`20261203000006`)**
   - `services`, `clients`, `leads` (duplicate detection + scoring + approval-gated external outreach), `proposals`, `contracts`.
   - `security_assessments` & `findings` enforcing documented `authorization_ref`, `target_allowlist`, testing window, and Owner approval before VAPT begins, plus independent QA review.

6. **Finance, Marketing & Reporting (`20261203000007`)**
   - `budgets`, `invoices`, `expenses` (payment blocked without Owner approval), `marketing_campaigns`.
   - Real-time profitability & operational summary (`GET /reports/summary`) and Office Settings.

---

## Local Setup & Running

### 1. Apply Database Migrations
In your Supabase project's **SQL Editor**, run the migration files in `supabase/migrations/` in order:
1. `20261203000001_phase1_foundation.sql`
2. `20261203000002_phase1_seed_fn.sql`
3. `20261203000003_phase2_runtime_messaging_memory.sql`
4. `20261203000004_phase3_workflows_meetings_autonomy.sql`
5. `20261203000005_phase4_opportunities_ventures.sql`
6. `20261203000006_phase5_crm_clients_cyber_vapt.sql`
7. `20261203000007_phase6_finance_marketing_reports.sql`

### 2. Configure Environment Variables
Never commit `.env.local` or `.dev.vars`. Use `.env.example` as a reference:

- **`apps/worker/.dev.vars`**
  ```env
  SUPABASE_URL=https://your-project.supabase.co
  SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
  ALLOWED_ORIGIN=http://localhost:3000
  GEMINI_API_KEY=your-gemini-api-key
  GEMINI_DEFAULT_MODEL=gemini-3.5-flash-lite
  ```

- **`apps/web/.env.local`**
  ```env
  NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
  NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
  NEXT_PUBLIC_API_URL=http://localhost:8787
  ```

### 3. Install & Run
Node.js `>= 22.0.0` is recommended.

```bash
npm install
npm run typecheck
npm test
```

Start the Worker API and Web UI in separate terminals:
```bash
npm --workspace=@nexora/worker run dev   # http://localhost:8787
npm --workspace=@nexora/web run dev      # http://localhost:3000
```

Open `http://localhost:3000`, sign up / sign in via `/login`, and submit **Initialize Your Organization** on the Overview page to bootstrap your Owner account and seed the initial departments.

---

## Verification Status
- `@nexora/shared` typecheck passes.
- Full workspace `npm install`, `@nexora/agent-core` / `@nexora/worker` / `@nexora/web` typechecks, `vitest` unit tests (blocked on Windows by Application Control; run in Linux/Docker), and live Supabase migration checks are pending execution in a target environment.

---

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE.md)
- [Security Design](docs/SECURITY.md)
- [API Reference](docs/API.md)
- [Agent Design](docs/AGENT_DESIGN.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md)
