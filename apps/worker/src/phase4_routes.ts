import { z } from "zod";
import type { Caller, Store } from "./store";
import type { Phase3Store } from "./phase3_store";
import type { Phase4Store } from "./phase4_store";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const err = (status: number, code: string, message?: string) =>
  json({ error: { code, message: message ?? code } }, status);

const OpportunityInput = z.object({
  title: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(80),
  market: z.string().trim().min(2).max(120),
  evidence: z.string().max(4000).default(""),
  source_urls: z.array(z.string().url()).max(20).default([]),
  customer_segment: z.string().max(200).default(""),
  estimated_startup_cost_cents: z.number().int().min(0).default(0),
  risks: z.array(z.string().max(300)).max(20).default([]),
  feasibility_score: z.number().int().min(0).max(100).default(50),
  confidence_level: z.enum(["low", "medium", "high"]).default("low"),
  verified_facts: z.array(z.string().max(400)).max(20).default([]),
  ai_estimates: z.array(z.string().max(400)).max(20).default([]),
}).strict();

const BusinessPlanInput = z.object({
  opportunity_id: z.string().uuid(),
  summary: z.string().trim().min(10).max(6000),
  startup_cost_cents: z.number().int().min(0).default(0),
  revenue_model: z.string().trim().min(4).max(2000),
  risk_assessment: z.string().trim().min(4).max(2000),
}).strict();

const VentureInput = z.object({
  opportunity_id: z.string().uuid().optional(),
  approval_id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120),
  description: z.string().max(2000).default(""),
  budget_cents: z.number().int().min(0).default(0),
  lead_department_id: z.string().uuid().optional(),
}).strict();

const VenturePatch = z.object({
  status: z.enum(["planning", "building", "launched", "paused", "closed"]).optional(),
  budget_cents: z.number().int().min(0).optional(),
}).strict();

async function body<T>(req: Request, schema: z.ZodType<T>): Promise<{ ok: true; data: T } | { ok: false; res: Response }> {
  let raw: unknown;
  try { raw = await req.json(); } catch { return { ok: false, res: err(400, "invalid_json") }; }
  const r = schema.safeParse(raw);
  return r.success ? { ok: true, data: r.data } : { ok: false, res: err(400, "validation_failed", r.error.message) };
}

export async function handlePhase4Routes(
  store: Store,
  p3: Phase3Store | undefined,
  p4: Phase4Store,
  c: Caller,
  req: Request,
  url: URL,
): Promise<Response | null> {
  const { pathname: p } = url;
  const m = req.method;
  const canManage = c.role === "owner" || c.role === "admin" || c.role === "manager";

  if (p === "/opportunities" && m === "GET") return json({ data: await p4.listOpportunities(c.orgId) });
  if (p === "/ventures" && m === "GET") return json({ data: await p4.listVentures(c.orgId) });
  if (p === "/business-plans" && m === "GET") return json({ data: await p4.listBusinessPlans(c.orgId) });

  if (p === "/opportunities" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, OpportunityInput); if (!b.ok) return b.res;
    const row = await p4.insertOpportunity(c.orgId, { ...b.data, created_by_user_id: c.id });
    await store.audit(c.orgId, { actor_id: c.id, action: "opportunity.create", entity_type: "opportunity", entity_id: row.id, after: { title: b.data.title } });
    return json({ data: row }, 201);
  }

  const submitMatch = /^\/opportunities\/([^/]+)\/submit$/.exec(p);
  if (submitMatch && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const opp = await p4.getOpportunity(c.orgId, submitMatch[1]!);
    if (!opp) return err(404, "not_found");
    if (opp.source_urls.length === 0 && opp.verified_facts.length === 0) {
      return err(400, "evidence_required", "At least one source URL or verified fact is required before submitting an opportunity.");
    }
    if (!p3) return err(500, "approvals_unavailable");
    const appr = await p3.insertApproval(c.orgId, {
      kind: "venture.investment",
      payload: { opportunity_id: opp.id, title: opp.title, estimated_startup_cost_cents: opp.estimated_startup_cost_cents },
    });
    await p4.updateOpportunity(c.orgId, opp.id, { review_status: "submitted", approval_id: appr.id });
    await p3.insertNotification(c.orgId, {
      kind: "investment_proposal",
      title: `Investment proposal: ${opp.title}`,
      body: `Feasibility ${opp.feasibility_score}/100. Requires Owner approval.`,
      entity_type: "approval",
      entity_id: appr.id,
    });
    return json({ data: { id: opp.id, review_status: "submitted", approval_id: appr.id } });
  }

  if (p === "/business-plans" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, BusinessPlanInput); if (!b.ok) return b.res;
    const row = await p4.insertBusinessPlan(c.orgId, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "business_plan.create", entity_type: "business_plan", entity_id: row.id });
    return json({ data: row }, 201);
  }

  if (p === "/ventures" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, VentureInput); if (!b.ok) return b.res;

    // Non-owners MUST have an approved investment approval before creating a venture.
    if (c.role !== "owner") {
      if (!b.data.approval_id || !p3) return err(403, "owner_approval_required");
      const appr = await p3.getApproval(c.orgId, b.data.approval_id);
      if (!appr || appr.status !== "approved") return err(403, "owner_approval_required");
    }

    const row = await p4.insertVenture(c.orgId, { ...b.data, created_by: c.id });
    await store.audit(c.orgId, { actor_id: c.id, action: "venture.create", entity_type: "venture", entity_id: row.id, after: { name: b.data.name } });
    return json({ data: row }, 201);
  }

  const venturePatch = /^\/ventures\/([^/]+)$/.exec(p);
  if (venturePatch && m === "PATCH") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, VenturePatch); if (!b.ok) return b.res;
    await p4.updateVenture(c.orgId, venturePatch[1]!, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "venture.update", entity_type: "venture", entity_id: venturePatch[1]!, after: b.data });
    return json({ data: { id: venturePatch[1]!, ...b.data } });
  }

  return null;
}

