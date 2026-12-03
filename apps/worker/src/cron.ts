import { evaluateSchedule } from "@nexora/shared";
import type { AgentRecord, Store } from "./store";
import type { Phase3Store } from "./phase3_store";

export interface TickSummary {
  skipped?: string;
  agentsUpdated: number;
  tasksCreated: number;
  tasksRetried: number;
  tasksEscalated: number;
}

/**
 * Scheduled operations tick. Does NOT call AI models to simulate liveness.
 * Updates agent statuses from schedules/breaks, queues due recurring ops, and handles task retries/escalations.
 */
export async function runScheduledTick(
  store: Store,
  p3: Phase3Store,
  orgId: string,
  now = new Date(),
): Promise<TickSummary> {
  const org = await store.getOrg(orgId);
  if (!org) return { skipped: "org_not_found", agentsUpdated: 0, tasksCreated: 0, tasksRetried: 0, tasksEscalated: 0 };
  if (org.global_stop || org.autonomy_paused) {
    return { skipped: org.global_stop ? "global_stop" : "autonomy_paused", agentsUpdated: 0, tasksCreated: 0, tasksRetried: 0, tasksEscalated: 0 };
  }

  const agents = (await store.listAgents(orgId)) as AgentRecord[];
  const workingAgentIds: string[] = [];
  let agentsUpdated = 0;

  for (const ag of agents) {
    if (ag.activation_state !== "active") continue;
    const [schedules, breaks] = await Promise.all([
      store.listSchedules(orgId, ag.id),
      store.listBreaks(orgId, ag.id),
    ]);
    const sched = {
      timezone: schedules[0]?.timezone ?? org.timezone,
      shifts: schedules.length > 0
        ? schedules.map((s) => ({ days: s.days, start: s.start_time.slice(0, 5), end: s.end_time.slice(0, 5) }))
        : [{ days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00" }],
      breaks: breaks.map((b) => ({ start: b.start_time.slice(0, 5), end: b.end_time.slice(0, 5), allowMonitoring: b.allow_monitoring })),
      holidays: [],
    };
    const decision = evaluateSchedule(sched, now, {
      paused: ag.status === "paused",
      inMeeting: ag.status === "in_meeting",
      waitingApproval: ag.status === "waiting_for_approval",
      error: ag.status === "error",
    });
    if (decision.canExecuteTasks) workingAgentIds.push(ag.id);
    if (ag.status !== decision.status) {
      await store.updateAgent(orgId, ag.id, { status: decision.status });
      await p3.insertActivity(orgId, {
        actor_type: "system",
        event: "agent.status_changed",
        entity_type: "agent",
        entity_id: ag.id,
        data: { from: ag.status, to: decision.status },
      });
      agentsUpdated++;
    }
  }

  // Queue due scheduled operations into real tasks
  const ops = await p3.listScheduledOps(orgId);
  let tasksCreated = 0;
  for (const op of ops) {
    if (!op.enabled) continue;
    const lastMs = op.last_run_at ? new Date(op.last_run_at).getTime() : 0;
    if (now.getTime() - lastMs < op.interval_minutes * 60_000) continue;

    const assignee = workingAgentIds[0] ?? null;
    const task = await store.insertTask(orgId, {
      title: `[Scheduled] ${op.name}`,
      description: `Recurring operation: ${op.kind}`,
      department_id: op.department_id,
      assigned_agent_id: assignee,
      status: assignee ? "assigned" : "backlog",
      priority_score: 60,
    });
    await p3.updateScheduledOp(orgId, op.id, { last_run_at: now.toISOString() });
    await p3.insertActivity(orgId, {
      actor_type: "system",
      event: "scheduled_op.queued",
      entity_type: "task",
      entity_id: task.id,
      data: { op_id: op.id, kind: op.kind },
    });
    tasksCreated++;
  }

  // Handle failed tasks: retry or escalate
  const tasks = await store.listTasks(orgId);
  let tasksRetried = 0;
  let tasksEscalated = 0;
  for (const t of tasks) {
    if (t.status !== "failed") continue;
    const raw = t as unknown as { retry_count?: number; max_retries?: number };
    const retries = raw.retry_count ?? 0;
    const maxRetries = raw.max_retries ?? 2;
    if (retries < maxRetries) {
      await store.updateTask(orgId, t.id, { status: "assigned", retry_count: retries + 1 });
      tasksRetried++;
    } else {
      await store.updateTask(orgId, t.id, { status: "blocked" });
      await p3.insertNotification(orgId, {
        kind: "task_escalated",
        title: `Task escalated: ${t.title}`,
        body: `Task exceeded max retries (${maxRetries}) and requires manager or Owner review.`,
        entity_type: "task",
        entity_id: t.id,
      });
      tasksEscalated++;
    }
  }

  return { agentsUpdated, tasksCreated, tasksRetried, tasksEscalated };
}

