import { Type, type FunctionDeclaration } from "@google/genai";
import { z } from "zod";
import { authorizeToolCall, type PermissionGrant, type Principal } from "@nexora/shared";

/** Documented schemas and permission policies for every agent tool. */
export const TOOL_SCHEMAS = {
  "message.send": z.object({
    conversation_id: z.string().uuid(),
    content: z.string().trim().min(1).max(2000),
    message_type: z.enum(["chat", "delegation", "handover", "summary", "status"]).default("chat"),
    related_task_id: z.string().uuid().optional(),
  }).strict(),

  "task.update_status": z.object({
    task_id: z.string().uuid(),
    status: z.enum(["in_progress", "blocked", "review", "completed", "failed"]),
    result_summary: z.string().max(2000).optional(),
  }).strict(),

  "task.delegate": z.object({
    parent_task_id: z.string().uuid(),
    assignee_agent_id: z.string().uuid(),
    title: z.string().trim().min(2).max(160),
    description: z.string().max(2000).default(""),
  }).strict(),

  "memory.write": z.object({
    layer: z.enum(["employee", "department", "organization", "project"]),
    title: z.string().trim().min(2).max(160),
    content: z.string().trim().min(1).max(4000),
  }).strict(),

  "approval.request": z.object({
    kind: z.string().trim().min(2).max(80),
    summary: z.string().trim().min(2).max(1000),
  }).strict(),
} as const;

export const GEMINI_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "message.send",
    description: "Send a short, natural spoken-style message to a persistent conversation.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        conversation_id: { type: Type.STRING },
        content: { type: Type.STRING },
        message_type: { type: Type.STRING, enum: ["chat", "delegation", "handover", "summary", "status"] },
        related_task_id: { type: Type.STRING },
      },
      required: ["conversation_id", "content"],
    },
  },
  {
    name: "task.update_status",
    description: "Update a task status explicitly when work progresses or finishes.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        task_id: { type: Type.STRING },
        status: { type: Type.STRING, enum: ["in_progress", "blocked", "review", "completed", "failed"] },
        result_summary: { type: Type.STRING },
      },
      required: ["task_id", "status"],
    },
  },
  {
    name: "task.delegate",
    description: "Delegate a subtask to another agent.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        parent_task_id: { type: Type.STRING },
        assignee_agent_id: { type: Type.STRING },
        title: { type: Type.STRING },
        description: { type: Type.STRING },
      },
      required: ["parent_task_id", "assignee_agent_id", "title"],
    },
  },
  {
    name: "memory.write",
    description: "Store a persistent fact or summary in one of the 4 memory layers.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        layer: { type: Type.STRING, enum: ["employee", "department", "organization", "project"] },
        title: { type: Type.STRING },
        content: { type: Type.STRING },
      },
      required: ["layer", "title", "content"],
    },
  },
  {
    name: "approval.request",
    description: "Request human Owner approval before any external, financial, or restricted action.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ["kind", "summary"],
    },
  },
];

export type ToolExecutor = (name: string, args: Record<string, unknown>) => Promise<unknown>;

export interface GatewayResult {
  ok: boolean;
  status: "executed" | "approval_required" | "denied" | "invalid_args";
  reason?: string;
  output?: unknown;
}

export async function executeThroughGateway(
  principal: Principal,
  toolName: string,
  rawArgs: Record<string, unknown>,
  grants: PermissionGrant[],
  opts: { globalStop: boolean },
  exec: ToolExecutor,
  onAudit: (entry: { tool: string; status: string; reason?: string }) => Promise<void>,
): Promise<GatewayResult> {
  const auth = authorizeToolCall(principal, toolName, grants, opts);
  if (!auth.allowed) {
    await onAudit({ tool: toolName, status: "denied", reason: auth.reason });
    return { ok: false, status: "denied", reason: auth.reason };
  }

  const schema = TOOL_SCHEMAS[toolName as keyof typeof TOOL_SCHEMAS];
  if (!schema) {
    await onAudit({ tool: toolName, status: "denied", reason: "unknown_tool" });
    return { ok: false, status: "denied", reason: "unknown_tool" };
  }

  const parsed = schema.safeParse(rawArgs);
  if (!parsed.success) {
    await onAudit({ tool: toolName, status: "invalid_args", reason: parsed.error.message });
    return { ok: false, status: "invalid_args", reason: parsed.error.message };
  }

  if (auth.needsApproval) {
    await onAudit({ tool: toolName, status: "approval_required" });
    return { ok: false, status: "approval_required", reason: "owner_approval_required" };
  }

  const output = await exec(toolName, parsed.data as Record<string, unknown>);
  await onAudit({ tool: toolName, status: "executed" });
  return { ok: true, status: "executed", output };
}

