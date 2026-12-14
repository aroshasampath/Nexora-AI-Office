import { z } from "zod";
import type { Store, Caller } from "./store";
import { handlePhase2Routes, type RuntimeConfig } from "./phase2_routes";
import { handlePhase3Routes } from "./phase3_routes";
import type { Phase3Store } from "./phase3_store";
import { handlePhase4Routes } from "./phase4_routes";
import type { Phase4Store } from "./phase4_store";
import { handlePhase5Routes } from "./phase5_routes";
import type { Phase5Store } from "./phase5_store";
import { handlePhase6Routes } from "./phase6_routes";
import type { Phase6Store } from "./phase6_store";

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...headers } });
const err = (status: number, code: string, message?: string) => json({ error: { code, message: message ?? code } }, status);

const BootstrapInput = z.object({
  organization_name: z.string().trim().min(2).max(100),
  timezone: z.string().trim().min(1).max(60).default("UTC"),
}).strict();

const DepartmentInput = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
  description: z.string().max(500).optional(),
}).strict();

const DepartmentPatch = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().max(500).optional(),
  status: z.enum(["active", "paused", "archived"]).optional(),
  budget_cents: z.number().int().min(0).optional(),
  monthly_token_budget: z.number().int().min(0).optional(),
}).strict();

const UnitInput = z.object({
  department_id: z.string().uuid(),
  name: z.string().trim().min(2).max(80),
  slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
}).strict();

const UnitPatch = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  status: z.enum(["active", "paused", "archived"]).optional(),
}).strict();

const AgentInput = z.object({
  name: z.string().trim().min(2).max(80),
  job_title: z.string().trim().min(2).max(120),
  primary_department_id: z.string().uuid().optional(),
  business_unit_id: z.string().uuid().optional(),
  manager_agent_id: z.string().uuid().optional(),
  responsibilities: z.array(z.string().max(200)).max(30).default([]),
  system_instructions: z.string().max(8000).default(""),
  token_budget: z.number().int().min(0).max(100_000_000).default(0),
}).strict();

const AgentPatch = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  job_title: z.string().trim().min(2).max(120).optional(),
  primary_department_id: z.string().uuid().nullable().optional(),
  business_unit_id: z.string().uuid().nullable().optional(),
  system_instructions: z.string().max(8000).optional(),
  responsibilities: z.array(z.string().max(200)).max(30).optional(),
  token_budget: z.number().int().min(0).max(100_000_000).optional(),
  status: z.enum(["idle", "paused", "off_duty"]).optional(),
  activation_state: z.enum(["disabled"]).optional(),
}).strict();

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const ScheduleInput = z.object({
  timezone: z.string().trim().min(1).max(60).default("UTC"),
  days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  start_time: z.string().regex(timeRegex),
  end_time: z.string().regex(timeRegex),
  on_call: z.boolean().default(false),
}).strict();

const BreakInput = z.object({
  kind: z.enum(["lunch", "short"]).default("short"),
  start_time: z.string().regex(timeRegex),
  end_time: z.string().regex(timeRegex),
  allow_monitoring: z.boolean().default(false),
}).strict();

const FlagsInput = z.object({ global_stop: z.boolean().optional(), autonomy_paused: z.boolean().optional() }).strict();

const MANAGE_ROLES = ["owner", "admin"];

export interface AppDeps extends RuntimeConfig {
  allowedOwnerEmails?: string;
  p3?: Phase3Store;
  p4?: Phase4Store;
  p5?: Phase5Store;
  p6?: Phase6Store;
}

export function createApp(store: Store, cfg: AppDeps = {}) {
  return async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/health") return json({ ok: true });

    const token = req.headers.get("authorization")?.replace(/^Bearer /i, "");
    if (!token) return err(401, "unauthenticated");
    const identity = await store.verifyToken(token);
    if (!identity) return err(401, "unauthenticated");

    try {
      if (url.pathname === "/office/bootstrap" && req.method === "POST") {
        if (cfg.allowedOwnerEmails) {
          const allow = cfg.allowedOwnerEmails.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
          if (allow.length > 0 && !allow.includes(identity.email.toLowerCase())) {
            return err(403, "bootstrap_restricted", "Only authorized owner accounts may initialize an organization.");
          }
        }
        const existing = await store.getCaller(identity.id);
        if (existing) return err(409, "already_bootstrapped");
        const b = await body(req, BootstrapInput); if (!b.ok) return b.res;
        const { orgId } = await store.bootstrapOwner(identity, b.data.organization_name, b.data.timezone);
        await store.audit(orgId, { actor_id: identity.id, action: "office.bootstrap", entity_type: "organization", entity_id: orgId, after: b.data });
        return json({ data: { organization_id: orgId } }, 201);
      }

      const caller = await store.getCaller(identity.id);
      if (!caller) return err(403, "no_organization");
      return await route(store, caller, req, url, cfg);
    } catch (e) {
      const msg = (e as Error).message;
      console.error(JSON.stringify({ level: "error", path: url.pathname, msg }));
      return err(500, "internal_error", msg);
    }
  };
}

async function body<T>(req: Request, schema: z.ZodType<T>): Promise<{ ok: true; data: T } | { ok: false; res: Response }> {
  let raw: unknown;
  try { raw = await req.json(); } catch { return { ok: false, res: err(400, "invalid_json") }; }
  const r = schema.safeParse(raw);
  return r.success ? { ok: true, data: r.data } : { ok: false, res: err(400, "validation_failed", r.error.message) };
}

function matchPath(path: string, prefix: string): { id: string; sub?: string } | null {
  if (!path.startsWith(prefix + "/")) return null;
  const parts = path.slice(prefix.length + 1).split("/");
  if (!parts[0] || parts.length > 2) return null;
  return { id: parts[0], sub: parts[1] };
}

async function route(store: Store, c: Caller, req: Request, url: URL, cfg: AppDeps): Promise<Response> {
  const { pathname: p } = url; const m = req.method;
  const canManage = MANAGE_ROLES.includes(c.role);

  if (p === "/office" && m === "GET") return json({ data: await store.getOrg(c.orgId) });
  if (p === "/departments" && m === "GET") return json({ data: await store.listDepartments(c.orgId) });
  if (p === "/business-units" && m === "GET") return json({ data: await store.listBusinessUnits(c.orgId, url.searchParams.get("department_id") ?? undefined) });
  if (p === "/employees" && m === "GET") return json({ data: await store.listAgents(c.orgId) });
  if (p === "/audit-logs" && m === "GET") {
    if (!canManage) return err(403, "forbidden");
    return json({ data: await store.listAuditLogs(c.orgId, 100) });
  }

  const empSub = matchPath(p, "/employees");
  if (empSub?.sub === "schedules" && m === "GET") return json({ data: await store.listSchedules(c.orgId, empSub.id) });
  if (empSub?.sub === "breaks" && m === "GET") return json({ data: await store.listBreaks(c.orgId, empSub.id) });

  // All writes are blocked while the emergency stop is on (except releasing it, owner only).
  const isStopRoute = p === "/office/flags" && m === "PATCH";
  if (m !== "GET" && !isStopRoute) {
    const org = await store.getOrg(c.orgId);
    if (org?.global_stop) return err(423, "global_emergency_stop");
  }

  if (isStopRoute) {
    if (c.role !== "owner") return err(403, "owner_only");
    const b = await body(req, FlagsInput); if (!b.ok) return b.res;
    if (Object.keys(b.data).length === 0) return err(400, "no_changes");
    await store.setOrgFlags(c.orgId, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "office.flags.update", entity_type: "organization", entity_id: c.orgId, after: b.data });
    return json({ data: b.data });
  }

  if (p === "/departments" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, DepartmentInput); if (!b.ok) return b.res;
    const row = await store.insertDepartment(c.orgId, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "department.create", entity_type: "department", entity_id: row.id, after: b.data });
    return json({ data: row }, 201);
  }

  const deptMatch = matchPath(p, "/departments");
  if (deptMatch && !deptMatch.sub && m === "PATCH") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, DepartmentPatch); if (!b.ok) return b.res;
    await store.updateDepartment(c.orgId, deptMatch.id, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "department.update", entity_type: "department", entity_id: deptMatch.id, after: b.data });
    return json({ data: { id: deptMatch.id, ...b.data } });
  }

  if (p === "/business-units" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, UnitInput); if (!b.ok) return b.res;
    const row = await store.insertBusinessUnit(c.orgId, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "business_unit.create", entity_type: "business_unit", entity_id: row.id, after: b.data });
    return json({ data: row }, 201);
  }

  const unitMatch = matchPath(p, "/business-units");
  if (unitMatch && !unitMatch.sub && m === "PATCH") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, UnitPatch); if (!b.ok) return b.res;
    await store.updateBusinessUnit(c.orgId, unitMatch.id, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "business_unit.update", entity_type: "business_unit", entity_id: unitMatch.id, after: b.data });
    return json({ data: { id: unitMatch.id, ...b.data } });
  }

  if (p === "/employees" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, AgentInput); if (!b.ok) return b.res;
    const row = await store.insertAgent(c.orgId, { ...b.data, activation_state: "draft", status: "off_duty", created_by: c.id });
    await store.audit(c.orgId, { actor_id: c.id, action: "agent.create", entity_type: "agent", entity_id: row.id, after: b.data });
    return json({ data: row }, 201);
  }

  if (empSub && !empSub.sub && m === "PATCH") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, AgentPatch); if (!b.ok) return b.res;
    await store.updateAgent(c.orgId, empSub.id, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "agent.update", entity_type: "agent", entity_id: empSub.id, after: b.data });
    return json({ data: { id: empSub.id, ...b.data } });
  }

  if (empSub?.sub === "activate" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const agent = await store.getAgent(c.orgId, empSub.id);
    if (!agent) return err(404, "not_found");
    if (!agent.system_instructions.trim() || agent.responsibilities.length === 0) {
      return err(400, "validation_failed", "Agent requires system_instructions and at least one responsibility before activation");
    }
    await store.updateAgent(c.orgId, empSub.id, { activation_state: "active", status: "idle" });
    await store.audit(c.orgId, { actor_id: c.id, action: "agent.activate", entity_type: "agent", entity_id: empSub.id });
    return json({ data: { id: empSub.id, activation_state: "active" } });
  }

  if (empSub?.sub === "schedules" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, ScheduleInput); if (!b.ok) return b.res;
    const row = await store.insertSchedule(c.orgId, empSub.id, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "agent.schedule.create", entity_type: "agent", entity_id: empSub.id, after: b.data });
    return json({ data: row }, 201);
  }

  if (empSub?.sub === "breaks" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, BreakInput); if (!b.ok) return b.res;
    const row = await store.insertBreak(c.orgId, empSub.id, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "agent.break.create", entity_type: "agent", entity_id: empSub.id, after: b.data });
    return json({ data: row }, 201);
  }

  const p2 = await handlePhase2Routes(store, c, req, url, cfg);
  if (p2) return p2;

  if (cfg.p3) {
    const p3Res = await handlePhase3Routes(store, cfg.p3, c, req, url);
    if (p3Res) return p3Res;
  }

  if (cfg.p4) {
    const p4Res = await handlePhase4Routes(store, cfg.p3, cfg.p4, c, req, url);
    if (p4Res) return p4Res;
  }

  if (cfg.p5) {
    const p5Res = await handlePhase5Routes(store, cfg.p3, cfg.p5, c, req, url);
    if (p5Res) return p5Res;
  }

  if (cfg.p6) {
    const p6Res = await handlePhase6Routes(store, cfg.p3, cfg.p4, cfg.p5, cfg.p6, c, req, url, cfg.byokEncryptionKey);
    if (p6Res) return p6Res;
  }

  return err(404, "not_found");
}
