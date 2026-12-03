import { createClient } from "@supabase/supabase-js";
import type { Env } from "./store";

export interface WorkflowStepDef {
  name: string;
  requires_approval?: boolean;
}

export interface WorkflowRecord {
  id: string;
  name: string;
  slug: string;
  steps: WorkflowStepDef[];
  requires_approval: boolean;
  status: string;
}

export interface WorkflowRunRecord {
  id: string;
  workflow_id: string;
  status: "running" | "waiting_approval" | "completed" | "failed" | "cancelled";
  current_step: number;
  state: Record<string, unknown>;
  approval_id: string | null;
  retry_count: number;
  max_retries: number;
}

export interface ApprovalRecord {
  id: string;
  kind: string;
  requested_by_agent_id: string | null;
  payload: Record<string, unknown>;
  status: "pending" | "approved" | "rejected" | "expired" | "cancelled";
  created_at: string;
}

export interface MeetingRecord {
  id: string;
  title: string;
  kind: string;
  department_id: string | null;
  conversation_id: string | null;
  status: "scheduled" | "in_progress" | "completed" | "cancelled";
  summary: string | null;
  action_items: unknown[];
}

export interface ScheduledOpRecord {
  id: string;
  name: string;
  kind: string;
  department_id: string | null;
  interval_minutes: number;
  last_run_at: string | null;
  enabled: boolean;
}

export interface Phase3Store {
  listWorkflows(orgId: string): Promise<WorkflowRecord[]>;
  getWorkflow(orgId: string, id: string): Promise<WorkflowRecord | null>;
  insertWorkflow(orgId: string, w: Record<string, unknown>): Promise<{ id: string }>;
  listWorkflowRuns(orgId: string): Promise<WorkflowRunRecord[]>;
  getWorkflowRun(orgId: string, id: string): Promise<WorkflowRunRecord | null>;
  insertWorkflowRun(orgId: string, r: Record<string, unknown>): Promise<{ id: string }>;
  updateWorkflowRun(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  findRunByApproval(orgId: string, approvalId: string): Promise<WorkflowRunRecord | null>;
  listApprovals(orgId: string): Promise<ApprovalRecord[]>;
  getApproval(orgId: string, id: string): Promise<ApprovalRecord | null>;
  insertApproval(orgId: string, a: Record<string, unknown>): Promise<{ id: string }>;
  updateApproval(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listMeetings(orgId: string): Promise<MeetingRecord[]>;
  getMeeting(orgId: string, id: string): Promise<MeetingRecord | null>;
  insertMeeting(orgId: string, m: Record<string, unknown>): Promise<{ id: string }>;
  updateMeeting(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listTemplates(orgId: string): Promise<unknown[]>;
  getTemplate(orgId: string, id: string): Promise<Record<string, unknown> | null>;
  insertTemplate(orgId: string, t: Record<string, unknown>): Promise<{ id: string }>;
  listScheduledOps(orgId: string): Promise<ScheduledOpRecord[]>;
  insertScheduledOp(orgId: string, s: Record<string, unknown>): Promise<{ id: string }>;
  updateScheduledOp(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listNotifications(orgId: string): Promise<unknown[]>;
  insertNotification(orgId: string, n: Record<string, unknown>): Promise<{ id: string }>;
  markNotificationRead(orgId: string, id: string): Promise<void>;
  listActivityLogs(orgId: string, limit: number): Promise<unknown[]>;
  insertActivity(orgId: string, a: { actor_type: "human" | "agent" | "system"; actor_id?: string; event: string; entity_type?: string; entity_id?: string; data?: unknown }): Promise<void>;
  listAllActiveOrgIds(): Promise<string[]>;
}

export function supabasePhase3Store(env: Env): Phase3Store {
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = <T>(r: { data: T | null; error: { message: string } | null }): T => {
    if (r.error || r.data === null || r.data === undefined) throw new Error(r.error?.message ?? "db_error");
    return r.data;
  };
  const check = (r: { error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
  };

  return {
    async listWorkflows(orgId) { return must(await db.from("workflows").select("*").eq("organization_id", orgId).order("name")); },
    async getWorkflow(orgId, id) { const { data } = await db.from("workflows").select("*").eq("organization_id", orgId).eq("id", id).maybeSingle(); return data; },
    async insertWorkflow(orgId, w) { return must(await db.from("workflows").insert({ organization_id: orgId, ...w }).select("id").single()); },
    async listWorkflowRuns(orgId) { return must(await db.from("workflow_runs").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })); },
    async getWorkflowRun(orgId, id) { const { data } = await db.from("workflow_runs").select("*").eq("organization_id", orgId).eq("id", id).maybeSingle(); return data; },
    async insertWorkflowRun(orgId, r) { return must(await db.from("workflow_runs").insert({ organization_id: orgId, ...r }).select("id").single()); },
    async updateWorkflowRun(orgId, id, patch) { check(await db.from("workflow_runs").update(patch).eq("organization_id", orgId).eq("id", id)); },
    async findRunByApproval(orgId, approvalId) { const { data } = await db.from("workflow_runs").select("*").eq("organization_id", orgId).eq("approval_id", approvalId).maybeSingle(); return data; },
    async listApprovals(orgId) { return must(await db.from("approvals").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })); },
    async getApproval(orgId, id) { const { data } = await db.from("approvals").select("*").eq("organization_id", orgId).eq("id", id).maybeSingle(); return data; },
    async insertApproval(orgId, a) { return must(await db.from("approvals").insert({ organization_id: orgId, ...a }).select("id").single()); },
    async updateApproval(orgId, id, patch) { check(await db.from("approvals").update(patch).eq("organization_id", orgId).eq("id", id)); },
    async listMeetings(orgId) { return must(await db.from("meetings").select("*").eq("organization_id", orgId).order("scheduled_at", { ascending: false })); },
    async getMeeting(orgId, id) { const { data } = await db.from("meetings").select("*").eq("organization_id", orgId).eq("id", id).maybeSingle(); return data; },
    async insertMeeting(orgId, m) { return must(await db.from("meetings").insert({ organization_id: orgId, ...m }).select("id").single()); },
    async updateMeeting(orgId, id, patch) { check(await db.from("meetings").update(patch).eq("organization_id", orgId).eq("id", id)); },
    async listTemplates(orgId) { return must(await db.from("employee_templates").select("*").eq("organization_id", orgId).order("name")); },
    async getTemplate(orgId, id) { const { data } = await db.from("employee_templates").select("*").eq("organization_id", orgId).eq("id", id).maybeSingle(); return data; },
    async insertTemplate(orgId, t) { return must(await db.from("employee_templates").insert({ organization_id: orgId, ...t }).select("id").single()); },
    async listScheduledOps(orgId) { return must(await db.from("scheduled_operations").select("*").eq("organization_id", orgId).order("name")); },
    async insertScheduledOp(orgId, s) { return must(await db.from("scheduled_operations").insert({ organization_id: orgId, ...s }).select("id").single()); },
    async updateScheduledOp(orgId, id, patch) { check(await db.from("scheduled_operations").update(patch).eq("organization_id", orgId).eq("id", id)); },
    async listNotifications(orgId) { return must(await db.from("notifications").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(50)); },
    async insertNotification(orgId, n) { return must(await db.from("notifications").insert({ organization_id: orgId, ...n }).select("id").single()); },
    async markNotificationRead(orgId, id) { check(await db.from("notifications").update({ read_at: new Date().toISOString() }).eq("organization_id", orgId).eq("id", id)); },
    async listActivityLogs(orgId, limit) { return must(await db.from("activity_logs").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(limit)); },
    async insertActivity(orgId, a) { check(await db.from("activity_logs").insert({ organization_id: orgId, ...a })); },
    async listAllActiveOrgIds() {
      const rows = must<Array<{ id: string }>>(await db.from("organizations").select("id").eq("global_stop", false));
      return rows.map((r) => r.id);
    },
  };
}

