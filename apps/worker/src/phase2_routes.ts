import { z } from "zod";
import { createGeminiClient, dedupeHash, runAgentTurn, RUNTIME_LIMITS, type LLMClient } from "@nexora/agent-core";
import { decryptSecret } from "./crypto";
import type { Caller, Store } from "./store";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const err = (status: number, code: string, message?: string) =>
  json({ error: { code, message: message ?? code } }, status);

const ProjectInput = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().max(1000).optional(),
  department_id: z.string().uuid().optional(),
  budget_cents: z.number().int().min(0).default(0),
}).strict();

const TaskInput = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().max(4000).default(""),
  project_id: z.string().uuid().optional(),
  department_id: z.string().uuid().optional(),
  assigned_agent_id: z.string().uuid().optional(),
  priority_score: z.number().int().min(0).max(100).default(50),
  deadline_at: z.string().datetime().optional(),
}).strict();

const TaskPatch = z.object({
  status: z.enum(["backlog", "assigned", "in_progress", "waiting_approval", "blocked", "review", "completed", "cancelled", "failed"]).optional(),
  assigned_agent_id: z.string().uuid().nullable().optional(),
  priority_score: z.number().int().min(0).max(100).optional(),
  result_summary: z.string().max(4000).optional(),
}).strict();

const DelegateInput = z.object({
  assignee_agent_id: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  description: z.string().max(2000).default(""),
}).strict();

const ConversationInput = z.object({
  kind: z.enum(["direct", "department", "cross_department", "meeting", "project"]),
  title: z.string().trim().min(2).max(120),
  department_id: z.string().uuid().optional(),
  project_id: z.string().uuid().optional(),
  max_messages: z.number().int().min(2).max(500).default(50),
}).strict();

const MessageInput = z.object({
  content: z.string().trim().min(1).max(4000),
  message_type: z.enum(["chat", "delegation", "handover", "summary", "status", "system"]).default("chat"),
  related_task_id: z.string().uuid().optional(),
  related_project_id: z.string().uuid().optional(),
}).strict();

const MemoryInput = z.object({
  layer: z.enum(["employee", "department", "organization", "project"]),
  title: z.string().trim().min(2).max(160),
  content: z.string().trim().min(1).max(8000),
  agent_id: z.string().uuid().optional(),
  department_id: z.string().uuid().optional(),
  project_id: z.string().uuid().optional(),
  visibility: z.enum(["private", "department", "organization", "project"]).default("internal" as never),
}).strict();

const RunAgentInput = z.object({
  prompt: z.string().trim().min(1).max(4000),
  conversation_id: z.string().uuid().optional(),
  task_id: z.string().uuid().optional(),
}).strict();

async function body<T>(req: Request, schema: z.ZodType<T>): Promise<{ ok: true; data: T } | { ok: false; res: Response }> {
  let raw: unknown;
  try { raw = await req.json(); } catch { return { ok: false, res: err(400, "invalid_json") }; }
  const r = schema.safeParse(raw);
  return r.success ? { ok: true, data: r.data } : { ok: false, res: err(400, "validation_failed", r.error.message) };
}

export interface RuntimeConfig {
  byokEncryptionKey?: string;
  geminiApiKey?: string;
  defaultModel?: string;
  llmFactory?: (model: string) => LLMClient;
}

export async function handlePhase2Routes(
  store: Store,
  c: Caller,
  req: Request,
  url: URL,
  cfg: RuntimeConfig,
): Promise<Response | null> {
  const { pathname: p } = url;
  const m = req.method;
  const canManage = c.role === "owner" || c.role === "admin" || c.role === "manager";

  if (p === "/projects" && m === "GET") return json({ data: await store.listProjects(c.orgId) });
  if (p === "/projects" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, ProjectInput); if (!b.ok) return b.res;
    const row = await store.insertProject(c.orgId, { ...b.data, created_by: c.id });
    await store.audit(c.orgId, { actor_id: c.id, action: "project.create", entity_type: "project", entity_id: row.id, after: b.data });
    return json({ data: row }, 201);
  }

  if (p === "/tasks" && m === "GET") return json({ data: await store.listTasks(c.orgId) });
  if (p === "/tasks" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, TaskInput); if (!b.ok) return b.res;
    const status = b.data.assigned_agent_id ? "assigned" : "backlog";
    const row = await store.insertTask(c.orgId, { ...b.data, status, created_by_user_id: c.id });
    await store.audit(c.orgId, { actor_id: c.id, action: "task.create", entity_type: "task", entity_id: row.id, after: b.data });
    return json({ data: row }, 201);
  }

  const taskPatchMatch = /^\/tasks\/([^/]+)$/.exec(p);
  if (taskPatchMatch && m === "PATCH") {
    if (!canManage) return err(403, "forbidden");
    const taskId = taskPatchMatch[1]!;
    const b = await body(req, TaskPatch); if (!b.ok) return b.res;
    await store.updateTask(c.orgId, taskId, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "task.update", entity_type: "task", entity_id: taskId, after: b.data });
    return json({ data: { id: taskId, ...b.data } });
  }

  const delegateMatch = /^\/tasks\/([^/]+)\/delegate$/.exec(p);
  if (delegateMatch && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const parent = await store.getTask(c.orgId, delegateMatch[1]!);
    if (!parent) return err(404, "not_found");
    if (parent.delegation_depth >= RUNTIME_LIMITS.maxDelegationDepth) {
      return err(400, "max_delegation_depth_reached");
    }
    const b = await body(req, DelegateInput); if (!b.ok) return b.res;
    const child = await store.insertTask(c.orgId, {
      title: b.data.title,
      description: b.data.description,
      project_id: parent.project_id,
      department_id: parent.department_id,
      assigned_agent_id: b.data.assignee_agent_id,
      parent_task_id: parent.id,
      delegation_depth: parent.delegation_depth + 1,
      status: "assigned",
      created_by_user_id: c.id,
    });
    await store.audit(c.orgId, { actor_id: c.id, action: "task.delegate", entity_type: "task", entity_id: child.id, after: b.data });
    return json({ data: child }, 201);
  }

  if (p === "/conversations" && m === "GET") return json({ data: await store.listConversations(c.orgId) });
  if (p === "/conversations" && m === "POST") {
    const b = await body(req, ConversationInput); if (!b.ok) return b.res;
    const row = await store.insertConversation(c.orgId, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "conversation.create", entity_type: "conversation", entity_id: row.id, after: b.data });
    return json({ data: row }, 201);
  }

  const msgMatch = /^\/conversations\/([^/]+)\/messages$/.exec(p);
  if (msgMatch && m === "GET") return json({ data: await store.listMessages(c.orgId, msgMatch[1]!) });
  if (msgMatch && m === "POST") {
    const convId = msgMatch[1]!;
    const conv = await store.getConversation(c.orgId, convId);
    if (!conv) return err(404, "not_found");
    if (conv.message_count >= conv.max_messages) return err(400, "conversation_message_limit_reached");
    const b = await body(req, MessageInput); if (!b.ok) return b.res;
    const window10s = Math.floor(Date.now() / 10_000);
    const hash = dedupeHash(c.id, convId, `${window10s}::${b.data.content}`);
    const row = await store.insertMessage(c.orgId, {
      conversation_id: convId,
      sender_type: "human",
      sender_user_id: c.id,
      message_type: b.data.message_type,
      content: b.data.content,
      related_task_id: b.data.related_task_id,
      related_project_id: b.data.related_project_id,
      dedupe_hash: hash,
    });
    return json({ data: row }, 201);
  }

  if (p === "/memory" && m === "GET") {
    return json({ data: await store.searchMemory(c.orgId, { layer: url.searchParams.get("layer") ?? undefined, q: url.searchParams.get("q") ?? undefined }) });
  }
  if (p === "/memory" && m === "POST") {
    const b = await body(req, MemoryInput); if (!b.ok) return b.res;
    const row = await store.insertMemory(c.orgId, { ...b.data, source_type: "human", source_id: c.id });
    await store.audit(c.orgId, { actor_id: c.id, action: "memory.create", entity_type: "agent_memory", entity_id: row.id, after: { layer: b.data.layer, title: b.data.title } });
    return json({ data: row }, 201);
  }

  if (p === "/ai-usage" && m === "GET") return json({ data: await store.listModelUsage(c.orgId, 100) });

  const runMatch = /^\/employees\/([^/]+)\/run$/.exec(p);
  if (runMatch && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const agent = await store.getAgent(c.orgId, runMatch[1]!);
    if (!agent) return err(404, "not_found");
    const b = await body(req, RunAgentInput); if (!b.ok) return b.res;
    const org = await store.getOrg(c.orgId);
    if (!org) return err(404, "not_found");

    const orgSecret = await store.getOrgGeminiSecret?.(c.orgId).catch(() => null);
    const orgApiKey = orgSecret?.gemini_api_key_enc ? await decryptSecret(orgSecret.gemini_api_key_enc, cfg.byokEncryptionKey) : undefined;
    const effectiveKey = orgApiKey || cfg.geminiApiKey;
    const model = agent.model_config?.model || orgSecret?.default_model || cfg.defaultModel || "gemini-3.5-flash-lite";
    const llm = cfg.llmFactory ? cfg.llmFactory(model) : effectiveKey ? createGeminiClient(effectiveKey, model) : null;
    if (!llm) return err(503, "gemini_not_configured", "No Gemini API key configured. Add your key in Office Settings.");

    const [grants, schedules, breaks, memories] = await Promise.all([
      store.listAgentGrants(c.orgId, agent.id),
      store.listSchedules(c.orgId, agent.id),
      store.listBreaks(c.orgId, agent.id),
      store.searchMemory(c.orgId, { q: b.data.prompt.slice(0, 80) }),
    ]);

    const schedule = {
      timezone: schedules[0]?.timezone ?? org.timezone,
      shifts: schedules.length > 0 ? schedules.map((s) => ({ days: s.days, start: s.start_time.slice(0, 5), end: s.end_time.slice(0, 5) })) : [{ days: [0, 1, 2, 3, 4, 5, 6], start: "00:00", end: "23:59" }],
      breaks: breaks.map((br) => ({ start: br.start_time.slice(0, 5), end: br.end_time.slice(0, 5), allowMonitoring: br.allow_monitoring })),
      holidays: [],
    };

    let outcome;
    try {
      outcome = await runAgentTurn({
        agent: {
          id: agent.id, orgId: c.orgId, name: agent.name, jobTitle: agent.job_title,
          responsibilities: agent.responsibilities, systemInstructions: agent.system_instructions,
          model, activationState: agent.activation_state, tokenBudget: agent.token_budget,
          tokensUsed: agent.tokens_used, paused: agent.status === "paused",
        },
        schedule,
        grants,
        globalStop: org.global_stop,
        autonomyPaused: org.autonomy_paused,
        prompt: b.data.prompt,
        memoryContext: memories.slice(0, 5).map((mItem) => `[${mItem.layer}] ${mItem.title}: ${mItem.content}`),
      }, {
        llm,
        execTool: async (tool, args) => {
          if (tool === "message.send") {
            return store.insertMessage(c.orgId, {
              conversation_id: args.conversation_id,
              sender_type: "agent",
              sender_agent_id: agent.id,
              message_type: args.message_type ?? "chat",
              content: args.content,
              related_task_id: args.related_task_id ?? b.data.task_id,
              dedupe_hash: dedupeHash(agent.id, String(args.conversation_id), String(args.content)),
            });
          }
          if (tool === "task.update_status") {
            await store.updateTask(c.orgId, String(args.task_id), { status: args.status, result_summary: args.result_summary });
            return { updated: true };
          }
          if (tool === "memory.write") {
            return store.insertMemory(c.orgId, {
              layer: args.layer, title: args.title, content: args.content,
              agent_id: agent.id, source_type: "agent", source_id: agent.id,
            });
          }
          return { ok: true };
        },
        onUsage: async (u) => {
          await store.insertModelUsage(c.orgId, {
            agent_id: agent.id, task_id: b.data.task_id, model: u.model,
            input_tokens: u.inputTokens, output_tokens: u.outputTokens, duration_ms: u.durationMs,
            status: u.status, error_message: u.error,
          });
        },
        onAudit: async (e) => {
          await store.audit(c.orgId, { actor_type: "agent", actor_id: agent.id, action: `tool.${e.tool}.${e.status}`, entity_type: "agent", entity_id: agent.id, after: e });
        },
      });
    } catch (llmErr) {
      const msg = (llmErr as Error).message;
      await store.insertModelUsage(c.orgId, {
        agent_id: agent.id, task_id: b.data.task_id, model,
        input_tokens: 0, output_tokens: 0, duration_ms: 0,
        status: "error", error_message: msg,
      }).catch(() => {});
      return err(502, "gemini_error", msg);
    }

    if (outcome.executed && outcome.tokensUsedThisTurn > 0) {
      await store.updateAgent(c.orgId, agent.id, { tokens_used: agent.tokens_used + outcome.tokensUsedThisTurn });
    }
    if (outcome.executed && b.data.conversation_id) {
      const replyText = outcome.finalText || "Done — I've processed that request.";
      const window10s = Math.floor(Date.now() / 10_000);
      await store.insertMessage(c.orgId, {
        conversation_id: b.data.conversation_id,
        sender_type: "agent",
        sender_agent_id: agent.id,
        message_type: "chat",
        content: replyText,
        related_task_id: b.data.task_id,
        dedupe_hash: dedupeHash(agent.id, b.data.conversation_id, `${window10s}::${replyText}`),
      });
    }

    return json({ data: outcome });
  }

  return null;
}

