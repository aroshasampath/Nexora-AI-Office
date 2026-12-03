import { describe, it, expect } from "vitest";
import { createApp } from "./app";
import type { Store, Caller, AgentRecord, TaskRecord, ConversationRecord } from "./store";

function fakeStore(
  caller: Caller | null,
  stop = false,
  agentOverride?: Partial<AgentRecord>,
  taskOverride?: Partial<TaskRecord>,
  convOverride?: Partial<ConversationRecord>,
) {
  const audits: string[] = [];
  const flags = { id: "o", name: "Nexora", timezone: "UTC", global_stop: stop, autonomy_paused: false };
  const store: Store = {
    verifyToken: async (t) => (t === "good" ? { id: caller?.id ?? "u", email: "owner@nexora.test" } : null),
    getCaller: async () => caller,
    bootstrapOwner: async () => ({ orgId: "o" }),
    getOrg: async () => flags,
    setOrgFlags: async (_o, f) => { Object.assign(flags, f); },
    listDepartments: async () => [],
    insertDepartment: async () => ({ id: "d1" }),
    updateDepartment: async () => {},
    listBusinessUnits: async () => [],
    insertBusinessUnit: async () => ({ id: "u1" }),
    updateBusinessUnit: async () => {},
    listAgents: async () => [],
    getAgent: async () => ({
      id: "a1", name: "Ann", job_title: "Analyst", primary_department_id: null,
      system_instructions: "", responsibilities: [], model_config: {}, token_budget: 1000, tokens_used: 0,
      activation_state: "draft", status: "off_duty",
      ...agentOverride,
    }),
    insertAgent: async () => ({ id: "a1" }),
    updateAgent: async () => {},
    listAgentGrants: async () => [],
    listSchedules: async () => [],
    insertSchedule: async () => ({ id: "s1" }),
    listBreaks: async () => [],
    insertBreak: async () => ({ id: "b1" }),
    listProjects: async () => [],
    insertProject: async () => ({ id: "p1" }),
    listTasks: async () => [],
    getTask: async () => ({
      id: "t1", title: "Root", description: "", status: "assigned", priority_score: 50,
      assigned_agent_id: "a1", delegation_depth: 0, project_id: null, department_id: null,
      ...taskOverride,
    }),
    insertTask: async () => ({ id: "t2" }),
    updateTask: async () => {},
    listConversations: async () => [],
    getConversation: async () => ({
      id: "c1", kind: "direct", title: "Sync", max_messages: 50, message_count: 0, status: "active",
      ...convOverride,
    }),
    insertConversation: async () => ({ id: "c1" }),
    listMessages: async () => [],
    insertMessage: async () => ({ id: "m1" }),
    searchMemory: async () => [],
    insertMemory: async () => ({ id: "mem1" }),
    listModelUsage: async () => [],
    insertModelUsage: async () => {},
    listAuditLogs: async () => [],
    audit: async (_o, e) => { audits.push(e.action); },
  };
  return { store, audits, flags };
}
const owner: Caller = { id: "u", orgId: "o", role: "owner" };
const member: Caller = { id: "m", orgId: "o", role: "member" };
const req = (method: string, path: string, body?: unknown, token = "good") =>
  new Request("http://x" + path, {
    method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });

describe("api", () => {
  it("rejects unauthenticated", async () => {
    const { store } = fakeStore(owner);
    expect((await createApp(store)(req("GET", "/departments", undefined, "bad"))).status).toBe(401);
  });
  it("bootstraps owner when user has no organization yet", async () => {
    const { store, audits } = fakeStore(null);
    const r = await createApp(store)(req("POST", "/office/bootstrap", { organization_name: "Nexora AI" }));
    expect(r.status).toBe(201);
    expect(audits).toContain("office.bootstrap");
  });
  it("owner creates department and it is audited", async () => {
    const { store, audits } = fakeStore(owner);
    const r = await createApp(store)(req("POST", "/departments", { name: "Finance", slug: "finance" }));
    expect(r.status).toBe(201);
    expect(audits).toContain("department.create");
  });
  it("member cannot create departments", async () => {
    const { store } = fakeStore(member);
    expect((await createApp(store)(req("POST", "/departments", { name: "Finance", slug: "finance" }))).status).toBe(403);
  });
  it("rejects unknown fields (no privilege smuggling)", async () => {
    const { store } = fakeStore(owner);
    const r = await createApp(store)(req("POST", "/employees", { name: "Ann", job_title: "Analyst", activation_state: "active" }));
    expect(r.status).toBe(400);
  });
  it("blocks activation of incomplete agent config", async () => {
    const { store } = fakeStore(owner);
    expect((await createApp(store)(req("POST", "/employees/a1/activate"))).status).toBe(400);
  });
  it("allows activation when agent passes config validation", async () => {
    const { store, audits } = fakeStore(owner, false, { system_instructions: "Be accurate.", responsibilities: ["Research"] });
    expect((await createApp(store)(req("POST", "/employees/a1/activate"))).status).toBe(200);
    expect(audits).toContain("agent.activate");
  });
  it("enforces max delegation depth", async () => {
    const { store } = fakeStore(owner, false, undefined, { delegation_depth: 4 });
    const r = await createApp(store)(req("POST", "/tasks/t1/delegate", {
      assignee_agent_id: "00000000-0000-0000-0000-000000000001", title: "Subtask",
    }));
    expect(r.status).toBe(400);
  });
  it("enforces conversation message limit", async () => {
    const { store } = fakeStore(owner, false, undefined, undefined, { max_messages: 10, message_count: 10 });
    const r = await createApp(store)(req("POST", "/conversations/c1/messages", { content: "Hi" }));
    expect(r.status).toBe(400);
  });
  it("runs active agent turn with fake LLM and records usage", async () => {
    const { store } = fakeStore(owner, false, {
      activation_state: "active", status: "idle", system_instructions: "Be brief.", responsibilities: ["Research"],
    });
    const app = createApp(store, {
      llmFactory: () => ({
        generate: async () => ({ text: "Hey, I checked the numbers and we look good.", toolCalls: [], inputTokens: 12, outputTokens: 9 }),
      }),
    });
    const r = await app(req("POST", "/employees/a1/run", { prompt: "Quick update?" }));
    expect(r.status).toBe(200);
    const body = (await r.json()) as { data: { executed: boolean; finalText: string } };
    expect(body.data.executed).toBe(true);
    expect(body.data.finalText).toContain("checked the numbers");
  });
  it("emergency stop blocks writes; only owner releases", async () => {
    const { store, flags } = fakeStore(owner);
    const app = createApp(store);
    expect((await app(req("PATCH", "/office/flags", { global_stop: true }))).status).toBe(200);
    expect(flags.global_stop).toBe(true);
    expect((await app(req("POST", "/departments", { name: "Finance", slug: "finance" }))).status).toBe(423);
  });
  it("non-owner cannot touch emergency stop", async () => {
    const { store } = fakeStore({ ...owner, role: "admin" });
    expect((await createApp(store)(req("PATCH", "/office/flags", { global_stop: false }))).status).toBe(403);
  });
});
