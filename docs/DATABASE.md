# Database Schema — Nexora AI Office

Migrations are stored in `supabase/migrations/` and use UUID primary keys, foreign keys, `created_at`/`updated_at` timestamps, and status `CHECK` constraints.

## Phase 1 Tables (`20261203000001_phase1_foundation.sql`)
- `organizations`: Tenant root with `timezone`, `global_stop`, and `autonomy_paused`.
- `users`: Linked to `auth.users(id)`, scoped to `organization_id` with `role` (`owner`, `admin`, `manager`, `member`).
- `departments` & `business_units`: Organizational hierarchy.
- `agents`: AI employees with `activation_state` (`draft`, `validated`, `active`, `disabled`) and `status`.
- `department_memberships`: Many-to-many mapping between `agents` and `departments`.
- `agent_skills`, `agent_permissions`, `agent_schedules`, `agent_breaks`, `holidays`.
- `approvals`, `activity_logs`, `audit_logs` (append-only via trigger).

## Seed Helper (`20261203000002_phase1_seed_fn.sql`)
- `seed_default_departments(p_org_id)`: Seeds the 10 initial departments and 8 Cybersecurity business units for a newly bootstrapped organization.

