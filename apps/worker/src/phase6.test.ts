import { describe, it, expect } from "vitest";
import { createApp } from "./app";
import type { Store } from "./store";
import type { Phase3Store } from "./phase3_store";
import type { ExpenseRecord, Phase6Store } from "./phase6_store";

function makePhase6Env(approved = false) {
  const exp: ExpenseRecord = {
    id: "exp1", category: "Cloud", description: "Supabase Pro",
    amount_cents: 2500, status: "pending_approval", approval_id: "ap-pay",
  };
  const store: Store = {
    verifyToken: async () => ({ id: "u1", email: "owner@nexora.test" }),
    getCaller: async () => ({ id: "u1", orgId: "o1", role: "owner" }),
    bootstrapOwner: async () => ({ orgId: "o1" }),
    getOrg: async () => ({ id: "o1", name: "Nexora", timezone: "UTC", global_stop: false, autonomy_paused: false }),
    setOrgFlags: async () => {},
    listDepartments: async () => [],
    insertDepartment: async () => ({ id: "d1" }),
    updateDepartment: async () => {},
    listBusinessUnits: async () => [],
    insertBusinessUnit: async () => ({ id: "u1" }),
    updateBusinessUnit: async () => {},
    listAgents: async () => [],
    getAgent: async () => null,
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
    getTask: async () => null,
    insertTask: async () => ({ id: "t1" }),
    updateTask: async () => {},
    listConversations: async () => [],
    getConversation: async () => null,
    insertConversation: async () => ({ id: "c1" }),
    listMessages: async () => [],
    insertMessage: async () => ({ id: "m1" }),
    searchMemory: async () => [],
    insertMemory: async () => ({ id: "mem1" }),
    listModelUsage: async () => [{ input_tokens: 100, output_tokens: 50 }],
    insertModelUsage: async () => {},
    listAuditLogs: async () => [],
    audit: async () => {},
  };
  const p3: Partial<Phase3Store> = {
    getApproval: async () => ({
      id: "ap-pay", kind: "finance.payment", requested_by_agent_id: null,
      payload: {}, status: approved ? "approved" : "pending", created_at: "",
    }),
    insertApproval: async () => ({ id: "ap-pay" }),
    insertNotification: async () => ({ id: "n1" }),
  };
  const p6: Phase6Store = {
    updateOrgSettings: async () => {},
    listBudgets: async () => [],
    insertBudget: async () => ({ id: "b1" }),
    listInvoices: async () => [{ id: "inv1", client_id: "c1", invoice_number: "INV-001", amount_cents: 10000, status: "paid" }],
    insertInvoice: async () => ({ id: "inv1" }),
    updateInvoice: async () => {},
    listExpenses: async () => [exp],
    getExpense: async () => exp,
    insertExpense: async () => ({ id: "exp1" }),
    updateExpense: async (_o, _id, patch) => { Object.assign(exp, patch); },
    listCampaigns: async () => [],
    insertCampaign: async () => ({ id: "cmp1" }),
  };
  return { store, p3: p3 as Phase3Store, p6, exp };
}

const req = (method: string, path: string, body?: unknown) =>
  new Request("http://x" + path, {
    method, headers: { authorization: "Bearer good", "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });

describe("phase 6", () => {
  it("blocks expense payment without Owner approval", async () => {
    const { store, p3, p6 } = makePhase6Env(false);
    const r = await createApp(store, { p3, p6 })(req("POST", "/expenses/exp1/pay"));
    expect(r.status).toBe(403);
  });

  it("allows paying approved expense", async () => {
    const { store, p3, p6, exp } = makePhase6Env(true);
    const r = await createApp(store, { p3, p6 })(req("POST", "/expenses/exp1/pay"));
    expect(r.status).toBe(200);
    expect(exp.status).toBe("paid");
  });

  it("computes real profitability summary", async () => {
    const { store, p3, p6 } = makePhase6Env(true);
    const r = await createApp(store, { p3, p6 })(req("GET", "/reports/summary"));
    expect(r.status).toBe(200);
    const body = (await r.json()) as { data: { paid_revenue_cents: number; total_ai_tokens: number } };
    expect(body.data.paid_revenue_cents).toBe(10000);
    expect(body.data.total_ai_tokens).toBe(150);
  });
});

