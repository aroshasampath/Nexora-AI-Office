import { evaluateSchedule, type PermissionGrant, type ScheduleInput } from "@nexora/shared";
import { buildAgentSystemInstruction, type AgentIdentity, type LLMClient } from "./gemini";
import { RUNTIME_LIMITS } from "./limits";
import { executeThroughGateway, GEMINI_TOOL_DECLARATIONS, type ToolExecutor } from "./tools";

export interface RuntimeAgent extends AgentIdentity {
  id: string;
  orgId: string;
  model: string;
  activationState: "draft" | "validated" | "active" | "disabled";
  tokenBudget: number;
  tokensUsed: number;
  paused: boolean;
}

export interface AgentTurnContext {
  agent: RuntimeAgent;
  schedule: ScheduleInput;
  grants: PermissionGrant[];
  globalStop: boolean;
  autonomyPaused: boolean;
  prompt: string;
  memoryContext: string[];
  now?: Date;
}

export interface RuntimeHooks {
  llm: LLMClient;
  execTool: ToolExecutor;
  onUsage: (u: { model: string; inputTokens: number; outputTokens: number; durationMs: number; status: "ok" | "error" | "budget_exceeded"; error?: string }) => Promise<void>;
  onAudit: (e: { tool: string; status: string; reason?: string }) => Promise<void>;
}

export interface TurnOutcome {
  executed: boolean;
  reason?: string;
  finalText: string;
  iterations: number;
  tokensUsedThisTurn: number;
}

export async function runAgentTurn(ctx: AgentTurnContext, hooks: RuntimeHooks): Promise<TurnOutcome> {
  const { agent } = ctx;
  if (ctx.globalStop || ctx.autonomyPaused || agent.paused) {
    return { executed: false, reason: "paused_or_stopped", finalText: "", iterations: 0, tokensUsedThisTurn: 0 };
  }
  if (agent.activationState !== "active") {
    return { executed: false, reason: "agent_not_active", finalText: "", iterations: 0, tokensUsedThisTurn: 0 };
  }

  const schedDecision = evaluateSchedule(ctx.schedule, ctx.now ?? new Date(), { paused: agent.paused, globalStop: ctx.globalStop });
  if (!schedDecision.canExecuteTasks) {
    return { executed: false, reason: `schedule_${schedDecision.status}`, finalText: "", iterations: 0, tokensUsedThisTurn: 0 };
  }

  if (agent.tokenBudget > 0 && agent.tokensUsed >= agent.tokenBudget) {
    await hooks.onUsage({ model: agent.model, inputTokens: 0, outputTokens: 0, durationMs: 0, status: "budget_exceeded" });
    return { executed: false, reason: "token_budget_exceeded", finalText: "", iterations: 0, tokensUsedThisTurn: 0 };
  }

  const systemInstruction = buildAgentSystemInstruction(agent);
  let prompt = ctx.memoryContext.length > 0
    ? `Relevant memory:\n${ctx.memoryContext.join("\n")}\n\nCurrent task/message:\n${ctx.prompt}`
    : ctx.prompt;

  let totalTokens = 0;
  let finalText = "";
  let iterations = 0;

  for (let i = 0; i < RUNTIME_LIMITS.maxIterationsPerTurn; i++) {
    iterations++;
    const started = Date.now();
    const res = await hooks.llm.generate({
      model: agent.model,
      systemInstruction,
      prompt,
      tools: GEMINI_TOOL_DECLARATIONS,
    });
    const durationMs = Date.now() - started;
    totalTokens += res.inputTokens + res.outputTokens;
    await hooks.onUsage({ model: agent.model, inputTokens: res.inputTokens, outputTokens: res.outputTokens, durationMs, status: "ok" });

    if (res.text) finalText = res.text;
    if (res.toolCalls.length === 0) break;

    const results: string[] = [];
    for (const tc of res.toolCalls) {
      const gw = await executeThroughGateway(
        { id: agent.id, type: "agent", orgId: agent.orgId },
        tc.name,
        tc.args,
        ctx.grants,
        { globalStop: ctx.globalStop },
        hooks.execTool,
        hooks.onAudit,
      );
      results.push(`${tc.name} -> ${gw.status}${gw.reason ? ` (${gw.reason})` : ""}`);
    }
    prompt = `${prompt}\n\nTool results:\n${results.join("\n")}\nContinue and provide a short spoken-style update.`;
  }

  return { executed: true, finalText, iterations, tokensUsedThisTurn: totalTokens };
}

