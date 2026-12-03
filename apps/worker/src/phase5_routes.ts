import { z } from "zod";
import type { Caller, Store } from "./store";
import type { Phase3Store } from "./phase3_store";
import type { Phase5Store } from "./phase5_store";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const err = (status: number, code: string, message?: string) =>
  json({ error: { code, message: message ?? code } }, status);

const ServiceInput = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
  category: z.string().trim().min(2).max(80),
  description: z.string().max(1000).default(""),
}).strict();

const LeadInput = z.object({
  company_name: z.string().trim().min(2).max(160),
  domain: z.string().max(120).optional(),
  contact_name: z.string().max(120).optional(),
  contact_email: z.string().email().optional(),
  source_url: z.string().url().optional(),
  segment: z.string().max(80).default("general"),
  score: z.number().int().min(0).max(100).default(50),
}).strict();

const ClientInput = z.object({
  company_name: z.string().trim().min(2).max(160),
  domain: z.string().max(120).optional(),
  contact_name: z.string().max(120).optional(),
  contact_email: z.string().email().optional(),
  industry: z.string().max(80).optional(),
}).strict();

const ProposalInput = z.object({
  client_id: z.string().uuid().optional(),
  lead_id: z.string().uuid().optional(),
  service_id: z.string().uuid().optional(),
  title: z.string().trim().min(2).max(160),
  amount_cents: z.number().int().min(0).default(0),
  scope_summary: z.string().max(4000).default(""),
}).strict();

const ContractInput = z.object({
  client_id: z.string().uuid(),
  proposal_id: z.string().uuid().optional(),
  title: z.string().trim().min(2).max(160),
  scope: z.string().trim().min(4).max(4000),
  value_cents: z.number().int().min(0).default(0),
}).strict();

const AssessmentInput = z.object({
  client_id: z.string().uuid(),
  contract_id: z.string().uuid().optional(),
  title: z.string().trim().min(2).max(160),
  assessment_type: z.enum(["vapt", "audit", "grc", "cloud_review", "soc"]),
  authorization_ref: z.string().max(200).default(""),
  target_allowlist: z.array(z.string().trim().min(1)).max(100).default([]),
  exclusion_list: z.array(z.string().trim().min(1)).max(100).default([]),
  window_start: z.string().datetime().optional(),
  window_end: z.string().datetime().optional(),
}).strict();

const FindingInput = z.object({
  assessment_id: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  severity: z.enum(["critical", "high", "medium", "low", "info"]),
  target: z.string().trim().min(1).max(200),
  evidence: z.string().max(4000).default(""),
  remediation: z.string().max(4000).default(""),
}).strict();

async function body<T>(req: Request, schema: z.ZodType<T>): Promise<{ ok: true; data: T } | { ok: false; res: Response }> {
  let raw: unknown;
  try { raw = await req.json(); } catch { return { ok: false, res: err(400, "invalid_json") }; }
  const r = schema.safeParse(raw);
  return r.success ? { ok: true, data: r.data } : { ok: false, res: err(400, "validation_failed", r.error.message) };
}

export async function handlePhase5Routes(
  store: Store,
  p3: Phase3Store | undefined,
  p5: Phase5Store,
  c: Caller,
  req: Request,
  url: URL,
): Promise<Response | null> {
  const { pathname: p } = url;
  const m = req.method;
  const canManage = c.role === "owner" || c.role === "admin" || c.role === "manager";

  if (p === "/services" && m === "GET") return json({ data: await p5.listServices(c.orgId) });
  if (p === "/clients" && m === "GET") return json({ data: await p5.listClients(c.orgId) });
  if (p === "/leads" && m === "GET") return json({ data: await p5.listLeads(c.orgId) });
  if (p === "/proposals" && m === "GET") return json({ data: await p5.listProposals(c.orgId) });
  if (p === "/contracts" && m === "GET") return json({ data: await p5.listContracts(c.orgId) });
  if (p === "/security-assessments" && m === "GET") return json({ data: await p5.listAssessments(c.orgId) });
  if (p === "/findings" && m === "GET") return json({ data: await p5.listFindings(c.orgId, url.searchParams.get("assessment_id") ?? undefined) });

  if (p === "/services" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, ServiceInput); if (!b.ok) return b.res;
    const row = await p5.insertService(c.orgId, b.data);
    return json({ data: row }, 201);
  }

  if (p === "/clients" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, ClientInput); if (!b.ok) return b.res;
    const row = await p5.insertClient(c.orgId, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "client.create", entity_type: "client", entity_id: row.id });
    return json({ data: row }, 201);
  }

  if (p === "/leads" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, LeadInput); if (!b.ok) return b.res;
    if (await p5.findDuplicateLead(c.orgId, b.data.company_name, b.data.contact_email)) {
      return err(409, "duplicate_lead", "A lead for this company/contact already exists.");
    }
    const row = await p5.insertLead(c.orgId, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "lead.create", entity_type: "lead", entity_id: row.id });
    return json({ data: row }, 201);
  }

  const reqOutreach = /^\/leads\/([^/]+)\/request-outreach$/.exec(p);
  if (reqOutreach && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const lead = await p5.getLead(c.orgId, reqOutreach[1]!);
    if (!lead) return err(404, "not_found");
    if (!p3) return err(500, "approvals_unavailable");
    const appr = await p3.insertApproval(c.orgId, {
      kind: "email.send_external",
      payload: { lead_id: lead.id, company_name: lead.company_name, contact_email: lead.contact_email },
    });
    await p5.updateLead(c.orgId, lead.id, { stage: "outreach_pending", outreach_approval_id: appr.id });
    await p3.insertNotification(c.orgId, {
      kind: "outreach_approval",
      title: `Outreach approval needed: ${lead.company_name}`,
      entity_type: "approval",
      entity_id: appr.id,
    });
    return json({ data: { id: lead.id, approval_id: appr.id } });
  }

  const sendOutreach = /^\/leads\/([^/]+)\/send-outreach$/.exec(p);
  if (sendOutreach && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const lead = await p5.getLead(c.orgId, sendOutreach[1]!);
    if (!lead) return err(404, "not_found");
    if (!lead.outreach_approval_id || !p3) return err(403, "owner_approval_required");
    const appr = await p3.getApproval(c.orgId, lead.outreach_approval_id);
    if (!appr || appr.status !== "approved") return err(403, "owner_approval_required");
    await p5.updateLead(c.orgId, lead.id, { stage: "contacted" });
    await store.audit(c.orgId, { actor_id: c.id, action: "lead.outreach_sent", entity_type: "lead", entity_id: lead.id });
    return json({ data: { id: lead.id, stage: "contacted" } });
  }

  const convertLead = /^\/leads\/([^/]+)\/convert$/.exec(p);
  if (convertLead && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const lead = await p5.getLead(c.orgId, convertLead[1]!);
    if (!lead) return err(404, "not_found");
    const client = await p5.insertClient(c.orgId, {
      company_name: lead.company_name, domain: lead.domain,
      contact_name: lead.contact_name, contact_email: lead.contact_email, status: "onboarding",
    });
    await p5.updateLead(c.orgId, lead.id, { stage: "won", client_id: client.id });
    await store.audit(c.orgId, { actor_id: c.id, action: "lead.converted", entity_type: "client", entity_id: client.id });
    return json({ data: { lead_id: lead.id, client_id: client.id } }, 201);
  }

  if (p === "/proposals" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, ProposalInput); if (!b.ok) return b.res;
    const row = await p5.insertProposal(c.orgId, b.data);
    return json({ data: row }, 201);
  }

  if (p === "/contracts" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, ContractInput); if (!b.ok) return b.res;
    const row = await p5.insertContract(c.orgId, b.data);
    return json({ data: row }, 201);
  }

  if (p === "/security-assessments" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, AssessmentInput); if (!b.ok) return b.res;
    let approvalId: string | undefined;
    if (p3) {
      const appr = await p3.insertApproval(c.orgId, {
        kind: "vapt.begin",
        payload: { title: b.data.title, authorization_ref: b.data.authorization_ref, target_allowlist: b.data.target_allowlist },
      });
      approvalId = appr.id;
    }
    const row = await p5.insertAssessment(c.orgId, { ...b.data, approval_id: approvalId });
    await store.audit(c.orgId, { actor_id: c.id, action: "security_assessment.create", entity_type: "security_assessment", entity_id: row.id });
    return json({ data: { id: row.id, approval_id: approvalId } }, 201);
  }

  // Strict VAPT Authorization & Scope Gate
  const beginVapt = /^\/security-assessments\/([^/]+)\/begin$/.exec(p);
  if (beginVapt && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const asmt = await p5.getAssessment(c.orgId, beginVapt[1]!);
    if (!asmt) return err(404, "not_found");
    if (!asmt.authorization_ref.trim()) return err(400, "authorization_required", "Documented client authorization_ref is required.");
    if (asmt.target_allowlist.length === 0) return err(400, "scope_required", "At least one target in target_allowlist is required.");
    if (!asmt.window_start || !asmt.window_end) return err(400, "testing_window_required");
    const now = Date.now();
    if (now < new Date(asmt.window_start).getTime() || now > new Date(asmt.window_end).getTime()) {
      return err(400, "outside_testing_window", "Current time is outside the authorized testing window.");
    }
    if (!asmt.approval_id || !p3) return err(403, "owner_approval_required");
    const appr = await p3.getApproval(c.orgId, asmt.approval_id);
    if (!appr || appr.status !== "approved") return err(403, "owner_approval_required");

    await p5.updateAssessment(c.orgId, asmt.id, { status: "in_progress" });
    await store.audit(c.orgId, { actor_id: c.id, action: "security_assessment.begin", entity_type: "security_assessment", entity_id: asmt.id });
    return json({ data: { id: asmt.id, status: "in_progress" } });
  }

  if (p === "/findings" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, FindingInput); if (!b.ok) return b.res;
    const row = await p5.insertFinding(c.orgId, b.data);
    return json({ data: row }, 201);
  }

  const qaFinding = /^\/findings\/([^/]+)\/qa-review$/.exec(p);
  if (qaFinding && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    await p5.updateFinding(c.orgId, qaFinding[1]!, { qa_reviewed: true });
    await store.audit(c.orgId, { actor_id: c.id, action: "finding.qa_reviewed", entity_type: "finding", entity_id: qaFinding[1]! });
    return json({ data: { id: qaFinding[1]!, qa_reviewed: true } });
  }

  return null;
}

