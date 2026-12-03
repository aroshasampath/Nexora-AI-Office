import { describe, it, expect } from "vitest";
import { createApp } from "./app";
import { runScheduledTick } from "./cron";
import type { Caller, Store } from "./store";
import type { ApprovalRecord, Phase3Store, WorkflowRunRecord } from "./phase3_store";

function makeStores(opts: { globalStop?: boolean; autonomyPaused?: boolean; failedTask?: boolean } = {}) {
  const notifications: string[] = [];
  const tasksCreated: string[] = [];
  const runState: WorkflowRunRecord = {
    id: "r1", workflow_id: "w1", status: "running", current_step: 0,
    state: {}, approval_id: null, retry_count: 0, max_retries: 2,
  };
  const apprState: ApprovalRecord = {
    id: "ap1", kind: "workflow:outreach", requested_by_agent_id: null,
    payload: { workflow_run_id: "r1" }, status: "pending", created_at: new Date().toISOString(),
  };

  const store: Store = {
    verifyToken: async () => ({ id: "u1", email: "owner@nexora.test" }),
    getCaller: async () => ({ id: "u1", orgId: "o1", role: "owner" }),
    bootstrapOwner: async () => ({ orgId: "o1" }),
    getOrg: async () => ({
      id: "o1", name: "Nexora", timezone: "UTC",
      global_stop: opts.globalStop ?? false, autonomy_paused: opts.autonomyPaused ?? false,
    }),
    setOrgFlags: async () => {},
    listDepartments: async () => [],
    insertDepartment: async () => ({ id: "d1" }),
    updateDepartment: async () => {},
    listBusinessUnits: async () => [],
    insertBusinessUnit: async () => ({ id: "u1" }),
    updateBusinessUnit: async () => {},
    listAgents: async () => [
      {
        id: "a1", name: "Maya", job_title: "Analyst", primary_department_id: null,
        system_instructions: "Hi", responsibilities: ["Research"], model_config: {},
        token_budget: 1000, tokens_used: 0, activation_state: "active", status: "off_duty",
      },
    ],
    getAgent: async () => null,
    insertAgent: async () => ({ id: "a1" }),
    updateAgent: async () => {},
    listAgentGrants: async () => [],
    listSchedules: async () => [{ timezone: "UTC", days: [1, 2, 3, 4, 5], start_time: "09:00:00", end_time: "17:00:00" }],
    insertSchedule: async () => ({ id: "s1" }),
    listBreaks: async () => [{ start_time: "13:00:00", end_time: "14:00:00", allow_monitoring: false }],
    insertBreak: async () => ({ id: "b1" }),
    listProjects: async () => [],
    insertProject: async () => ({ id: "p1" }),
    listTasks: async () => opts.failedTask
      ? [{ id: "t-fail", title: "Broken", description: "", status: "failed", priority_score: 50, assigned_agent_id: "a1", delegation_depth: 0, project_id: null, department_id: null, retry_count: 2, max_retries: 2 } as never]
      : [],
    getTask: async () => null,
    insertTask: async (_o, t) => { tasksCreated.push(String(t.title)); return { id: "t-new" }; },
    updateTask: async () => {},
    listConversations: async () => [],
    getConversation: async () => null,
    insertConversation: async () => ({ id: "c1" }),
    listMessages: async () => [],
    insertMessage: async () => ({ id: "m1" }),
    searchMemory: async () => [],
    insertMemory: async () => ({ id: "mem1" }),
    listModelUsage: async () => [],
    insertModelUsage: async () => {},
    listAuditLogs: async () => [],
    audit: async () => {},
  };

  const p3: Phase3Store = {
    listWorkflows: async () => [],
    getWorkflow: async () => ({ id: "w1", name: "Outreach", slug: "outreach", steps: [{ name: "Draft" }, { name: "Send", requires_approval: true }], requires_approval: false, status: "active" }),
    insertWorkflow: async () => ({ id: "w1" }),
    listWorkflowRuns: async () => [runState],
    getWorkflowRun: async () => runState,
    insertWorkflowRun: async () => ({ id: "r1" }),
    updateWorkflowRun: async (_o, _id, p) => { Object.assign(runState, p); },
    findRunByApproval: async () => runState,
    listApprovals: async () => [apprState],
    getApproval: async () => apprState,
    insertApproval: async () => ({ id: "ap1" }),
    updateApproval: async (_o, _id, p) => { Object.assign(apprState, p); },
    listMeetings: async () => [],
    getMeeting: async () => null,
    insertMeeting: async () => ({ id: "mt1" }),
    updateMeeting: async () => {},
    listTemplates: async () => [],
    getTemplate: async () => null,
    insertTemplate: async () => ({ id: "tpl1" }),
    listScheduledOps: async () => [{ id: "op1", name: "Daily Plan", kind: "daily_planning", department_id: null, interval_minutes: 60, last_run_at: null, enabled: true }],
    insertScheduledOp: async () => ({ id: "op1" }),
    updateScheduledOp: async () => {},
    listNotifications: async () => [],
    insertNotification: async (_o, n) => { notifications.push(String(n.title)); return { id: "n1" }; },
    markNotificationRead: async () => {},
    listActivityLogs: async () => [],
    insertActivity: async () => {},
    listAllActiveOrgIds: async () => ["o1"],
  };

  return { store, p3, runState, apprState, notifications, tasksCreated };
}

const req = (method: string, path: string, body?: unknown) =>
  new Request("http://x" + path, {
    method, headers: { authorization: "Bearer good", "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });

describe("phase 3", () => {
  it("workflow pauses at approval step and resumes when Owner approves", async () => {
    const { store, p3, runState } = makeStores();
    const app = createApp(store, { p3 });

    // Step 0 -> Step 1
    expect((await app(req("POST", "/workflow-runs/r1/advance"))).status).toBe(200);
    expect(runState.current_step).toBe(1);

    // Step 1 requires approval -> pauses
    expect((await app(req("POST", "/workflow-runs/r1/advance"))).status).toBe(200);
    expect(runState.status).toBe("waiting_approval");

    // Owner approves -> run resumes & advances
    expect((await app(req("POST", "/approvals/ap1/decide", { decision: "approved" }))).status).toBe(200);
    expect(runState.status).toBe("running");
    expect(runState.current_step).toBe(2);
  });

  it("cron tick respects autonomy_paused", async () => {
    const { store, p3 } = makeStores({ autonomyPaused: true });
    const res = await runScheduledTick(store, p3, "o1", new Date("2026-12-02T10:00:00Z"));
    expect(res.skipped).toBe("autonomy_paused");
  });

  it("cron tick updates agent status and queues due scheduled operations", async () => {
    const { store, p3, tasksCreated } = makeStores();
    const res = await runScheduledTick(store, p3, "o1", new Date("2026-12-02T10:00:00Z"));
    expect(res.agentsUpdated).toBe(1);
    expect(res.tasksCreated).toBe(1);
    expect(tasksCreated[0]).toContain("Daily Plan");
  });

  it("cron tick escalates task after max retries", async () => {
    const { store, p3, notifications } = makeStores({ failedTask: true });
    const res = await runScheduledTick(store, p3, "o1", new Date("2026-12-02T10:00:00Z"));
    expect(res.tasksEscalated).toBe(1);
    expect(notifications.some((n) => n.includes("Task escalated"))).toBe(true);
  });
});

