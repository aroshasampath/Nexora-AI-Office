# Security Design — Nexora AI Office

## Authentication & Authorization
- Supabase Auth issues user JWTs.
- Worker API verifies JWTs via `verifyToken` and resolves tenant membership from `users`.
- `OWNER_ONLY_ACTIONS` (`permission.grant`, `permission.revoke`, `approval.decide`, `finance.payment`, `emergency_stop.release`) are restricted to `human` principals with role `owner`.

## Agent Boundaries
- New AI employees are created in `draft` state with no permissions.
- Activation (`POST /employees/:id/activate`) requires `system_instructions` and at least one responsibility.
- `authorizeToolCall` rejects missing grants, self-issued grants (`grantedBy === agent.id`), and blocks all tool calls when `global_stop` is active.

## Database Security
- Row Level Security (RLS) is enabled on all Phase 1 tables.
- `audit_logs` has a `BEFORE UPDATE OR DELETE` trigger (`audit_immutable`) enforcing append-only history.
- `SUPABASE_SERVICE_ROLE_KEY` is never exposed to `apps/web`.

