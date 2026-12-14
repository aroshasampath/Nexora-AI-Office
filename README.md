# Nexora AI Office

**Autonomous AI-Powered Business Organization Platform**

Nexora AI Office is a persistent, cloud-first AI business organization controlled by a human Owner. It operates a structured company with departments, business units, AI employees with schedules and breaks, persistent multilingual conversations (English, සිංහල, Singlish), 4-layer memory, workflows, internal business ventures, CRM/client acquisition, authorized cybersecurity/VAPT operations, financial governance, per-organization BYOK Gemini keys, and full auditability.

---

## Architecture Overview

| Layer | Technology | Purpose |
|---|---|---|
| **Web Control Center** | Next.js (App Router), React, TypeScript | Glassmorphic Owner & executive UI with per-wing room backgrounds |
| **Control Plane & Runtime** | Cloudflare Workers, TypeScript, Cron Triggers | REST API, RBAC, Tool Gateway, Agent Runtime, Scheduled Ticks |
| **AI Engine** | Google Gemini API (`@google/genai`, `gemini-3.5-flash-lite`) | Function calling, structured outputs, per-org BYOK & per-agent models |
| **Database & Auth** | Supabase PostgreSQL, Auth, RLS | Multi-tenant persistence, Row Level Security, append-only audit logs |
| **Shared Core** | `@nexora/shared`, `@nexora/agent-core` | Schedule/break evaluator, permission engine, limits, prompt-injection defense |

---

## Repository Structure

```text
Nexora-AI-Office/
├─ apps/
│  ├─ web/                     # Next.js App Router frontend + custom wing backgrounds (public/)
│  └─ worker/                  # Cloudflare Worker API, Cron Trigger, AES-GCM BYOK & stores/routes
├─ packages/
│  ├─ shared/                  # Pure schedule/break evaluator & RBAC permission engine
│  └─ agent-core/              # Gemini client, Tool Gateway, runtime loop, limits & guards
├─ supabase/
│  └─ migrations/              # 8 ordered SQL migrations with RLS & triggers
├─ docs/                       # Architecture, DB, security, API, agent design & roadmap docs
├─ .env.example                # Placeholder environment template
└─ package.json                # npm workspaces root
```

---

## Implemented Capabilities (Phases 0–6 + BYOK)

1. **Organization & Hierarchy (`000001`, `000002`)**
   - Multi-tenant `organizations`, `users`, `departments`, `business_units`, `department_memberships`.
   - Owner bootstrap seeds 10 core departments and 8 Cybersecurity business units as editable data.
   - Optional `ALLOWED_OWNER_EMAILS` guard to restrict organization bootstrapping.
   - Configurable shifts, lunch/short breaks, holidays, and Global Emergency Stop.

2. **Agent Runtime, Multilingual Chat & 4-Layer Memory (`000003`)**
   - Google Gemini integration (`@google/genai`) with per-agent `model_config` and `token_budget`.
   - Natural spoken-style conversations supporting **English, Sinhala (සිංහල), and Singlish**.
   - Tool Gateway enforcing human-granted permissions, argument validation, and Owner approval gates.
   - Persistent `conversations` & `messages` with `max_messages` and rapid-duplicate `dedupe_hash` guards.
   - `projects`, `tasks`, `task_dependencies` with bounded delegation depth.
   - 4-layer `agent_memory` (`employee`, `department`, `organization`, `project`) with full-text search.

3. **Workflows, Meetings & Autonomous Operations (`000004`)**
   - `workflows` & `workflow_runs` with automatic pause (`waiting_approval`) and Owner approval resume.
   - `meetings` with summaries, action items converted to tasks, and memory recording.
   - Dynamic employee proposals from approved `employee_templates` (`draft` → validation → activation).
   - Cloudflare Cron Trigger (`*/15 * * * *`) updating agent schedules/breaks without idle LLM calls, queuing due `scheduled_operations`, and retrying/escalating failed tasks.

4. **Internal Business Ventures (`000005`)**
   - `opportunities` separating `verified_facts` & `source_urls` from `ai_estimates`.
   - Evidence-required submission for Owner investment approval.
   - `business_plans` and approval-gated `ventures`.

5. **CRM, Client Acquisition & Authorized VAPT (`000006`)**
   - `services`, `clients`, `leads` (duplicate detection + scoring + approval-gated external outreach), `proposals`, `contracts`.
   - `security_assessments` & `findings` enforcing documented `authorization_ref`, `target_allowlist`, testing window, and Owner approval before VAPT begins, plus independent QA review.

6. **Finance, Marketing, Reporting & BYOK (`000007`, `000008`)**
   - `budgets`, `invoices`, `expenses` (payment blocked without Owner approval), `marketing_campaigns`.
   - Real-time profitability & operational summary (`GET /reports/summary`).
   - **Per-Organization BYOK (`organization_secrets`)**: AES-256-GCM encrypted Gemini API keys managed by the Owner in Settings, never exposed back to the browser.

---

## Local Setup & Running

### 1. Apply Database Migrations
In your Supabase project's **SQL Editor**, run all 8 migration files in `supabase/migrations/` in order (`20261203000001` through `20261214000008`).

### 2. Configure Environment Variables
Never commit `.env.local` or `.dev.vars`. Use `.env.example` as a reference:

- **`apps/worker/.dev.vars`**
  ```env
  SUPABASE_URL=https://your-project.supabase.co
  SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
  ALLOWED_ORIGIN=http://localhost:3000
  ALLOWED_OWNER_EMAILS=owner@example.com
  BYOK_ENCRYPTION_KEY=your-64-char-hex-secret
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
Requires Node.js `>= 22.0.0`.

```bash
npm install
npm run typecheck
```

Start the Worker API and Web UI in separate terminals:
```bash
npm --workspace=@nexora/worker run dev   # http://localhost:8787
npm --workspace=@nexora/web run dev      # http://localhost:3000
```

Open `http://localhost:3000`, sign in via `/login`, and initialize your organization on Overview.

---

## Verification Status
- `npm install` and `npm run typecheck` pass across all 4 workspaces (`@nexora/shared`, `@nexora/agent-core`, `@nexora/worker`, `@nexora/web`).
- Local end-to-end flow verified against Supabase Cloud, Cloudflare Worker (`wrangler dev`), Next.js UI, and Gemini (`gemini-3.5-flash-lite`).
- `vitest` unit tests are blocked on Windows by Application Control policy and should be executed in Linux/Docker (`npm test`).

---

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE.md)
- [Security Design](docs/SECURITY.md)
- [API Reference](docs/API.md)
- [Agent Design](docs/AGENT_DESIGN.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md)
