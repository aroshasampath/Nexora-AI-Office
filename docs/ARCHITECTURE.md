# Architecture — Nexora AI Office

## Overview
Nexora AI Office uses a TypeScript monorepo:
- `apps/web`: Next.js App Router frontend (Supabase Auth + Worker API client).
- `apps/worker`: Cloudflare Worker control plane API (and future Agent Runtime, Cron Scheduler, and Workflows).
- `packages/shared`: Pure domain logic (`evaluateSchedule`, `authorizeToolCall`) shared across frontend and backend.
- `supabase/migrations`: PostgreSQL schema, Row Level Security (RLS), and seed functions.

## Core Principles
1. **Database as Source of Truth**: Every employee, department, schedule, approval, and audit entry is persisted in Supabase PostgreSQL.
2. **Owner Ultimate Authority**: Human `owner` role controls `global_stop`, `autonomy_paused`, approvals, and permission grants.
3. **No Direct Service-Role Exposure**: `SUPABASE_SERVICE_ROLE_KEY` lives only in the Worker environment.

