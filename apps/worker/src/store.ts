import { createClient } from "@supabase/supabase-js";
import type { PermissionGrant } from "@nexora/shared";

export type Role = "owner" | "admin" | "manager" | "member";
export interface Caller { id: string; orgId: string; role: Role }
export interface AuthIdentity { id: string; email: string }

export interface OrgRecord {
  id: string;
  name: string;
  timezone: string;
  global_stop: boolean;
  autonomy_paused: boolean;
}

export interface AgentRecord {
  id: string;
  name: string;
  job_title: string;
  primary_department_id: string | null;
  system_instructions: string;
  responsibilities: string[];
  model_config: { model?: string };
  token_budget: number;
  tokens_used: number;
  activation_state: "draft" | "validated" | "active" | "disabled";
  status: string;
}

export interface TaskRecord {
  id: string;
  title: string;
  description: string;
  status: string;
  priority_score: number;
  assigned_agent_id: string | null;
  delegation_depth: number;
  project_id: string | null;
  department_id: string | null;
}

export interface ConversationRecord {
  id: string;
  kind: string;
  title: string;
  max_messages: number;
  message_count: number;
  status: string;
}

/** Data access boundary. Handlers depend only on this interface so tests can fake it. */
export interface Store {
  verifyToken(token: string): Promise<AuthIdentity | null>;
  getCaller(userId: string): Promise<Caller | null>;
  bootstrapOwner(user: AuthIdentity, orgName: string, timezone: string): Promise<{ orgId: string }>;
  getOrg(orgId: string): Promise<OrgRecord | null>;
  setOrgFlags(orgId: string, flags: Partial<{ global_stop: boolean; autonomy_paused: boolean }>): Promise<void>;
  listDepartments(orgId: string): Promise<unknown[]>;
  insertDepartment(orgId: string, d: { name: string; slug: string; description?: string }): Promise<{ id: string }>;
  updateDepartment(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listBusinessUnits(orgId: string, departmentId?: string): Promise<unknown[]>;
  insertBusinessUnit(orgId: string, u: { department_id: string; name: string; slug: string }): Promise<{ id: string }>;
  updateBusinessUnit(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listAgents(orgId: string): Promise<unknown[]>;
  getAgent(orgId: string, id: string): Promise<AgentRecord | null>;
  insertAgent(orgId: string, a: Record<string, unknown>): Promise<{ id: string }>;
  updateAgent(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listAgentGrants(orgId: string, agentId: string): Promise<PermissionGrant[]>;
  listSchedules(orgId: string, agentId: string): Promise<Array<{ timezone: string; days: number[]; start_time: string; end_time: string }>>;
  insertSchedule(orgId: string, agentId: string, s: Record<string, unknown>): Promise<{ id: string }>;
  listBreaks(orgId: string, agentId: string): Promise<Array<{ start_time: string; end_time: string; allow_monitoring: boolean }>>;
  insertBreak(orgId: string, agentId: string, b: Record<string, unknown>): Promise<{ id: string }>;
  listProjects(orgId: string): Promise<unknown[]>;
  insertProject(orgId: string, p: Record<string, unknown>): Promise<{ id: string }>;
  listTasks(orgId: string): Promise<TaskRecord[]>;
  getTask(orgId: string, id: string): Promise<TaskRecord | null>;
  insertTask(orgId: string, t: Record<string, unknown>): Promise<{ id: string }>;
  updateTask(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listConversations(orgId: string): Promise<ConversationRecord[]>;
  getConversation(orgId: string, id: string): Promise<ConversationRecord | null>;
  insertConversation(orgId: string, c: Record<string, unknown>): Promise<{ id: string }>;
  listMessages(orgId: string, conversationId: string): Promise<unknown[]>;
  insertMessage(orgId: string, m: Record<string, unknown>): Promise<{ id: string }>;
  searchMemory(orgId: string, opts: { layer?: string; q?: string }): Promise<Array<{ id: string; layer: string; title: string; content: string }>>;
  insertMemory(orgId: string, m: Record<string, unknown>): Promise<{ id: string }>;
  listModelUsage(orgId: string, limit: number): Promise<unknown[]>;
  insertModelUsage(orgId: string, u: Record<string, unknown>): Promise<void>;
  listAuditLogs(orgId: string, limit: number): Promise<unknown[]>;
  audit(orgId: string, e: { actor_type?: "human" | "agent" | "system"; actor_id: string; action: string; entity_type?: string; entity_id?: string; after?: unknown }): Promise<void>;
  getOrgGeminiSecret?(orgId: string): Promise<{ gemini_api_key_enc: string | null; gemini_key_last4: string | null; default_model: string } | null>;
  setOrgGeminiSecret?(orgId: string, s: { gemini_api_key_enc: string; gemini_key_last4: string; default_model: string; updated_by: string }): Promise<void>;
  deleteOrgGeminiSecret?(orgId: string): Promise<void>;
}

export interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  ALLOWED_ORIGIN?: string;
  ALLOWED_OWNER_EMAILS?: string;
  BYOK_ENCRYPTION_KEY?: string;
  GEMINI_API_KEY?: string;
  GEMINI_DEFAULT_MODEL?: string;
}

export function supabaseStore(env: Env): Store {
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = <T>(r: { data: T | null; error: { message: string } | null }): T => {
    if (r.error || r.data === null || r.data === undefined) throw new Error(r.error?.message ?? "db_error");
    return r.data;
  };
  const check = (r: { error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
  };

  return {
    async verifyToken(token) {
      const { data, error } = await db.auth.getUser(token);
      if (error || !data.user) return null;
      return { id: data.user.id, email: data.user.email ?? "" };
    },
    async getCaller(userId) {
      const { data: u } = await db.from("users").select("id, organization_id, role").eq("id", userId).maybeSingle();
      return u ? { id: u.id, orgId: u.organization_id, role: u.role } : null;
    },
    async bootstrapOwner(user, orgName, timezone) {
      const org = must<{ id: string }>(await db.from("organizations").insert({ name: orgName, timezone }).select("id").single());
      check(await db.from("users").insert({ id: user.id, organization_id: org.id, email: user.email, role: "owner" }));
      check(await db.rpc("seed_default_departments", { p_org_id: org.id }));
      return { orgId: org.id };
    },
    async getOrg(orgId) {
      const { data } = await db.from("organizations").select("id, name, timezone, global_stop, autonomy_paused").eq("id", orgId).maybeSingle();
      return data;
    },
    async setOrgFlags(orgId, flags) {
      check(await db.from("organizations").update(flags).eq("id", orgId));
    },
    async listDepartments(orgId) {
      return must(await db.from("departments").select("*").eq("organization_id", orgId).order("name"));
    },
    async insertDepartment(orgId, d) {
      return must(await db.from("departments").insert({ organization_id: orgId, ...d }).select("id").single());
    },
    async updateDepartment(orgId, id, patch) {
      check(await db.from("departments").update(patch).eq("organization_id", orgId).eq("id", id));
    },
    async listBusinessUnits(orgId, departmentId) {
      let q = db.from("business_units").select("*").eq("organization_id", orgId);
      if (departmentId) q = q.eq("department_id", departmentId);
      return must(await q.order("name"));
    },
    async insertBusinessUnit(orgId, u) {
      return must(await db.from("business_units").insert({ organization_id: orgId, ...u }).select("id").single());
    },
    async updateBusinessUnit(orgId, id, patch) {
      check(await db.from("business_units").update(patch).eq("organization_id", orgId).eq("id", id));
    },
    async listAgents(orgId) {
      return must(await db.from("agents").select("*").eq("organization_id", orgId).order("name"));
    },
    async getAgent(orgId, id) {
      const { data } = await db.from("agents")
        .select("id, name, job_title, primary_department_id, system_instructions, responsibilities, model_config, token_budget, tokens_used, activation_state, status")
        .eq("organization_id", orgId).eq("id", id).maybeSingle();
      return data;
    },
    async insertAgent(orgId, a) {
      return must(await db.from("agents").insert({ organization_id: orgId, ...a }).select("id").single());
    },
    async updateAgent(orgId, id, patch) {
      check(await db.from("agents").update(patch).eq("organization_id", orgId).eq("id", id));
    },
    async listAgentGrants(orgId, agentId) {
      const rows = must<Array<{ tool: string; granted_by: string }>>(
        await db.from("agent_permissions").select("tool, granted_by").eq("organization_id", orgId).eq("agent_id", agentId),
      );
      return rows.map((r) => ({ tool: r.tool, grantedBy: r.granted_by }));
    },
    async listSchedules(orgId, agentId) {
      return must(await db.from("agent_schedules").select("timezone, days, start_time, end_time").eq("organization_id", orgId).eq("agent_id", agentId));
    },
    async insertSchedule(orgId, agentId, s) {
      return must(await db.from("agent_schedules").insert({ organization_id: orgId, agent_id: agentId, ...s }).select("id").single());
    },
    async listBreaks(orgId, agentId) {
      return must(await db.from("agent_breaks").select("start_time, end_time, allow_monitoring").eq("organization_id", orgId).eq("agent_id", agentId));
    },
    async insertBreak(orgId, agentId, b) {
      return must(await db.from("agent_breaks").insert({ organization_id: orgId, agent_id: agentId, ...b }).select("id").single());
    },
    async listProjects(orgId) {
      return must(await db.from("projects").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }));
    },
    async insertProject(orgId, p) {
      return must(await db.from("projects").insert({ organization_id: orgId, ...p }).select("id").single());
    },
    async listTasks(orgId) {
      return must(await db.from("tasks").select("*").eq("organization_id", orgId).order("priority_score", { ascending: false }));
    },
    async getTask(orgId, id) {
      const { data } = await db.from("tasks").select("*").eq("organization_id", orgId).eq("id", id).maybeSingle();
      return data;
    },
    async insertTask(orgId, t) {
      return must(await db.from("tasks").insert({ organization_id: orgId, ...t }).select("id").single());
    },
    async updateTask(orgId, id, patch) {
      check(await db.from("tasks").update(patch).eq("organization_id", orgId).eq("id", id));
    },
    async listConversations(orgId) {
      return must(await db.from("conversations").select("*").eq("organization_id", orgId).order("updated_at", { ascending: false }));
    },
    async getConversation(orgId, id) {
      const { data } = await db.from("conversations").select("*").eq("organization_id", orgId).eq("id", id).maybeSingle();
      return data;
    },
    async insertConversation(orgId, c) {
      return must(await db.from("conversations").insert({ organization_id: orgId, ...c }).select("id").single());
    },
    async listMessages(orgId, conversationId) {
      return must(await db.from("messages").select("*").eq("organization_id", orgId).eq("conversation_id", conversationId).order("created_at", { ascending: true }));
    },
    async insertMessage(orgId, m) {
      const row = must<{ id: string }>(await db.from("messages").insert({ organization_id: orgId, ...m }).select("id").single());
      const conv = await this.getConversation(orgId, String(m.conversation_id));
      if (conv) {
        check(await db.from("conversations").update({ message_count: conv.message_count + 1 }).eq("id", conv.id));
      }
      return row;
    },
    async searchMemory(orgId, opts) {
      let q = db.from("agent_memory").select("id, layer, title, content, visibility, created_at").eq("organization_id", orgId);
      if (opts.layer) q = q.eq("layer", opts.layer);
      if (opts.q) q = q.textSearch("search_vec", opts.q, { type: "plain" });
      return must(await q.order("created_at", { ascending: false }).limit(50));
    },
    async insertMemory(orgId, m) {
      return must(await db.from("agent_memory").insert({ organization_id: orgId, ...m }).select("id").single());
    },
    async listModelUsage(orgId, limit) {
      return must(await db.from("model_usage").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(limit));
    },
    async insertModelUsage(orgId, u) {
      check(await db.from("model_usage").insert({ organization_id: orgId, ...u }));
    },
    async listAuditLogs(orgId, limit) {
      return must(await db.from("audit_logs").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(limit));
    },
    async audit(orgId, e) {
      check(await db.from("audit_logs").insert({
        organization_id: orgId, actor_type: e.actor_type ?? "human", actor_id: e.actor_id, action: e.action,
        entity_type: e.entity_type, entity_id: e.entity_id, after: e.after ?? null,
      }));
    },
    async getOrgGeminiSecret(orgId) {
      const { data } = await db.from("organization_secrets")
        .select("gemini_api_key_enc, gemini_key_last4, default_model")
        .eq("organization_id", orgId).maybeSingle();
      return data;
    },
    async setOrgGeminiSecret(orgId, s) {
      check(await db.from("organization_secrets").upsert({ organization_id: orgId, ...s }, { onConflict: "organization_id" }));
    },
    async deleteOrgGeminiSecret(orgId) {
      check(await db.from("organization_secrets").delete().eq("organization_id", orgId));
    },
  };
}
