import { z } from "zod";
import type { Caller, Store } from "./store";
import type { Phase3Store } from "./phase3_store";
import { runScheduledTick } from "./cron";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const err = (status: number, code: string, message?: string) =>
  json({ error: { code, message: message ?? code } }, status);

const WorkflowInput = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
  requires_approval: z.boolean().default(false),
  steps: z.array(z.object({ name: z.string().min(1), requires_approval: z.boolean().optional() })).min(1).max(20),
}).strict();

const RunInput = z.object({
  workflow_id: z.string().uuid(),
  state: z.record(z.string(), z.unknown()).default({}),
}).strict();

const ApprovalInput = z.object({
  kind: z.string().trim().min(2).max(80),
  payload: z.record(z.string(), z.unknown()).default({}),
}).strict();

const DecideInput = z.object({
  decision: z.enum(["approved", "rejected"]),
}).strict();

const MeetingInput = z.object({
  title: z.string().trim().min(2).max(120),
  kind: z.enum(["department", "cross_department", "executive", "client"]).default("department"),
  department_id: z.string().uuid().optional(),
  scheduled_at: z.string().datetime().optional(),
}).strict();

const CompleteMeetingInput = z.object({
  summary: z.string().trim().min(2).max(4000),
  action_items: z.array(z.string().min(2).max(300)).max(20).default([]),
}).strict();

const TemplateInput = z.object({
  name: z.string().trim().min(2).max(80),
  job_title: z.string().trim().min(2).max(120),
  default_responsibilities: z.array(z.string().max(200)).min(1).max(20),
  default_instructions: z.string().trim().min(2).max(4000),
  max_token_budget: z.number().int().min(0).max(50_000_000).default(100_000),
}).strict();

const ProposeEmployeeInput = z.object({
  template_id: z.string().uuid(),
  name: z.string().trim().min(2).max(80),
  primary_department_id: z.string().uuid().optional(),
}).strict();

const ScheduledOpInput = z.object({
  name: z.string().trim().min(2).max(100),
  kind: z.enum([
    "daily_planning", "market_research", "opportunity_discovery", "competitor_research",
    "lead_discovery", "project_review", "quality_check", "weekly_report", "performance_review",
  ]),
  department_id: z.string().uuid().optional(),
  interval_minutes: z.number().int().min(15).max(43_200).default(1440),
}).strict();

async function body<T>(req: Request, schema: z.ZodType<T>): Promise<{ ok: true; data: T } | { ok: false; res: Response }> {
  let raw: unknown;
  try { raw = await req.json(); } catch { return { ok: false, res: err(400, "invalid_json") }; }
  const r = schema.safeParse(raw);
  return r.success ? { ok: true, data: r.data } : { ok: false, res: err(400, "validation_failed", r.error.message) };
}

export async function handlePhase3Routes(
  store: Store,
  p3: Phase3Store,
  c: Caller,
  req: Request,
  url: URL,
): Promise<Response | null> {
  const { pathname: p } = url;
  const m = req.method;
  const canManage = c.role === "owner" || c.role === "admin" || c.role === "manager";

  // Read routes
  if (p === "/workflows" && m === "GET") return json({ data: await p3.listWorkflows(c.orgId) });
  if (p === "/workflow-runs" && m === "GET") return json({ data: await p3.listWorkflowRuns(c.orgId) });
  if (p === "/approvals" && m === "GET") return json({ data: await p3.listApprovals(c.orgId) });
  if (p === "/meetings" && m === "GET") return json({ data: await p3.listMeetings(c.orgId) });
  if (p === "/employee-templates" && m === "GET") return json({ data: await p3.listTemplates(c.orgId) });
  if (p === "/scheduled-operations" && m === "GET") return json({ data: await p3.listScheduledOps(c.orgId) });
  if (p === "/notifications" && m === "GET") return json({ data: await p3.listNotifications(c.orgId) });
  if (p === "/activity-logs" && m === "GET") return json({ data: await p3.listActivityLogs(c.orgId, 50) });

  // Workflows & Runs
  if (p === "/workflows" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, WorkflowInput); if (!b.ok) return b.res;
    const row = await p3.insertWorkflow(c.orgId, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "workflow.create", entity_type: "workflow", entity_id: row.id, after: b.data });
    return json({ data: row }, 201);
  }

  if (p === "/workflow-runs" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, RunInput); if (!b.ok) return b.res;
    const wf = await p3.getWorkflow(c.orgId, b.data.workflow_id);
    if (!wf) return err(404, "not_found");
    const row = await p3.insertWorkflowRun(c.orgId, { workflow_id: wf.id, state: b.data.state, status: "running", current_step: 0 });
    await p3.insertActivity(c.orgId, { actor_type: "human", actor_id: c.id, event: "workflow_run.started", entity_type: "workflow_run", entity_id: row.id });
    return json({ data: row }, 201);
  }

  const advMatch = /^\/workflow-runs\/([^/]+)\/advance$/.exec(p);
  if (advMatch && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const run = await p3.getWorkflowRun(c.orgId, advMatch[1]!);
    if (!run) return err(404, "not_found");
    if (run.status !== "running") return err(400, "workflow_not_running");
    const wf = await p3.getWorkflow(c.orgId, run.workflow_id);
    if (!wf) return err(404, "not_found");

    const step = wf.steps[run.current_step];
    if (!step) {
      await p3.updateWorkflowRun(c.orgId, run.id, { status: "completed" });
      return json({ data: { id: run.id, status: "completed" } });
    }
    if (step.requires_approval || wf.requires_approval) {
      const appr = await p3.insertApproval(c.orgId, { kind: `workflow:${wf.slug}`, payload: { workflow_run_id: run.id, step: step.name } });
      await p3.updateWorkflowRun(c.orgId, run.id, { status: "waiting_approval", approval_id: appr.id });
      await p3.insertNotification(c.orgId, {
        kind: "approval_required",
        title: `Approval needed: ${wf.name}`,
        body: `Step "${step.name}" is waiting for Owner approval.`,
        entity_type: "approval",
        entity_id: appr.id,
      });
      return json({ data: { id: run.id, status: "waiting_approval", approval_id: appr.id } });
    }

    const nextStep = run.current_step + 1;
    const nextStatus = nextStep >= wf.steps.length ? "completed" : "running";
    await p3.updateWorkflowRun(c.orgId, run.id, { current_step: nextStep, status: nextStatus });
    return json({ data: { id: run.id, current_step: nextStep, status: nextStatus } });
  }

  // Approvals (Owner only to decide)
  if (p === "/approvals" && m === "POST") {
    const b = await body(req, ApprovalInput); if (!b.ok) return b.res;
    const row = await p3.insertApproval(c.orgId, b.data);
    await p3.insertNotification(c.orgId, { kind: "approval_required", title: `Approval requested: ${b.data.kind}`, entity_type: "approval", entity_id: row.id });
    return json({ data: row }, 201);
  }

  const decideMatch = /^\/approvals\/([^/]+)\/decide$/.exec(p);
  if (decideMatch && m === "POST") {
    if (c.role !== "owner") return err(403, "owner_only");
    const appr = await p3.getApproval(c.orgId, decideMatch[1]!);
    if (!appr) return err(404, "not_found");
    if (appr.status !== "pending") return err(400, "already_decided");
    const b = await body(req, DecideInput); if (!b.ok) return b.res;

    await p3.updateApproval(c.orgId, appr.id, { status: b.data.decision, decided_by: c.id, decided_at: new Date().toISOString() });
    await store.audit(c.orgId, { actor_id: c.id, action: `approval.${b.data.decision}`, entity_type: "approval", entity_id: appr.id });

    // Resume or cancel linked workflow run
    const linkedRun = await p3.findRunByApproval(c.orgId, appr.id);
    if (linkedRun) {
      if (b.data.decision === "approved") {
        await p3.updateWorkflowRun(c.orgId, linkedRun.id, { status: "running", current_step: linkedRun.current_step + 1, approval_id: null });
      } else {
        await p3.updateWorkflowRun(c.orgId, linkedRun.id, { status: "cancelled" });
      }
    }
    return json({ data: { id: appr.id, status: b.data.decision } });
  }

  // Meetings
  if (p === "/meetings" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, MeetingInput); if (!b.ok) return b.res;
    const conv = await store.insertConversation(c.orgId, { kind: "meeting", title: b.data.title, department_id: b.data.department_id });
    const row = await p3.insertMeeting(c.orgId, { ...b.data, conversation_id: conv.id, created_by: c.id });
    await store.audit(c.orgId, { actor_id: c.id, action: "meeting.create", entity_type: "meeting", entity_id: row.id, after: b.data });
    return json({ data: { id: row.id, conversation_id: conv.id } }, 201);
  }

  const startMeetMatch = /^\/meetings\/([^/]+)\/start$/.exec(p);
  if (startMeetMatch && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    await p3.updateMeeting(c.orgId, startMeetMatch[1]!, { status: "in_progress" });
    await p3.insertActivity(c.orgId, { actor_type: "human", actor_id: c.id, event: "meeting.started", entity_type: "meeting", entity_id: startMeetMatch[1]! });
    return json({ data: { id: startMeetMatch[1]!, status: "in_progress" } });
  }

  const endMeetMatch = /^\/meetings\/([^/]+)\/complete$/.exec(p);
  if (endMeetMatch && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const mt = await p3.getMeeting(c.orgId, endMeetMatch[1]!);
    if (!mt) return err(404, "not_found");
    const b = await body(req, CompleteMeetingInput); if (!b.ok) return b.res;
    await p3.updateMeeting(c.orgId, mt.id, { status: "completed", summary: b.data.summary, action_items: b.data.action_items });
    for (const item of b.data.action_items) {
      await store.insertTask(c.orgId, { title: item, department_id: mt.department_id, status: "backlog", created_by_user_id: c.id });
    }
    await store.insertMemory(c.orgId, {
      layer: "organization", title: `Meeting Summary: ${mt.title}`, content: b.data.summary,
      source_type: "meeting", source_id: mt.id, visibility: "organization",
    });
    return json({ data: { id: mt.id, status: "completed" } });
  }

  // Dynamic Employee Creation from approved templates (never grants elevated permissions)
  if (p === "/employee-templates" && m === "POST") {
    if (c.role !== "owner" && c.role !== "admin") return err(403, "forbidden");
    const b = await body(req, TemplateInput); if (!b.ok) return b.res;
    const row = await p3.insertTemplate(c.orgId, { ...b.data, created_by: c.id });
    return json({ data: row }, 201);
  }

  if (p === "/employees/propose" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, ProposeEmployeeInput); if (!b.ok) return b.res;
    const tpl = await p3.getTemplate(c.orgId, b.data.template_id);
    if (!tpl) return err(404, "template_not_found");
    const row = await store.insertAgent(c.orgId, {
      name: b.data.name,
      job_title: tpl.job_title,
      primary_department_id: b.data.primary_department_id,
      responsibilities: tpl.default_responsibilities,
      system_instructions: tpl.default_instructions,
      token_budget: tpl.max_token_budget,
      activation_state: "draft",
      status: "off_duty",
      created_by: c.id,
    });
    await store.audit(c.orgId, { actor_id: c.id, action: "agent.propose", entity_type: "agent", entity_id: row.id, after: { template_id: b.data.template_id } });
    return json({ data: row }, 201);
  }

  // Scheduled Operations & Manual Cron Tick
  if (p === "/scheduled-operations" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, ScheduledOpInput); if (!b.ok) return b.res;
    const row = await p3.insertScheduledOp(c.orgId, b.data);
    return json({ data: row }, 201);
  }

  if (p === "/cron/tick" && m === "POST") {
    if (c.role !== "owner" && c.role !== "admin") return err(403, "forbidden");
    const summary = await runScheduledTick(store, p3, c.orgId);
    return json({ data: summary });
  }

  const readNotif = /^\/notifications\/([^/]+)\/read$/.exec(p);
  if (readNotif && m === "POST") {
    await p3.markNotificationRead(c.orgId, readNotif[1]!);
    return json({ data: { id: readNotif[1]!, read: true } });
  }

  return null;
}

