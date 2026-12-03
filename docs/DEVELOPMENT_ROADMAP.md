# Development Roadmap — Nexora AI Office

- **Phase 0**: Workspace analysis, architecture, diagrams, security design (Done).
- **Phase 1**: DB migrations + RLS, shared schedule & permission engine, Worker control plane API, Next.js Owner dashboard, documentation (Code complete; unit tests & live DB migration verification pending local Windows Application Control & Supabase setup).
- **Phase 2**: Gemini API integration (`@google/genai`), `packages/agent-core` (runtime, tool gateway, limits, prompt-injection defense), persistent messaging & conversations, task lifecycle & delegation, 4-layer memory, Web UI pages (Conversations, Tasks, Memory, AI Usage) — code complete; install/typecheck/tests & live DB verification pending.
- **Phase 3**: Workflow engine (`workflows`, `workflow_runs`, approval pause/resume), Meetings, Dynamic employee creation from approved templates, Autonomous scheduled operations (`cron.ts`, `*/15 * * * *`), Notifications & Live Office UI — code complete; install/typecheck/tests & live DB verification pending.
- **Phase 4**: Business development (`opportunities`, `business_plans`, `ventures`), evidence-required opportunity submission, Owner investment approval gate, and Web UI pages (Opportunities, Business Ventures) — code complete; install/typecheck/tests & live DB verification pending.
- **Phase 5**: CRM (`leads`, `clients`, duplicate detection, approval-gated outreach), `services`, `proposals`, `contracts`, and authorized Cybersecurity/VAPT (`security_assessments`, `findings`, strict auth/scope/window/approval gate, QA review) — code complete; install/typecheck/tests & live DB verification pending.
- **Phase 6**: Finance & accounting (`budgets`, `invoices`, `expenses`, approval-gated payments), `marketing_campaigns`, real profitability reports (`/reports/summary`), and Office Settings — code complete; install/typecheck/tests & live DB verification pending.

