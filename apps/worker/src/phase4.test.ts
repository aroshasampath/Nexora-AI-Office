import { describe, it, expect } from "vitest";
import { createApp } from "./app";
import type { Store } from "./store";
import type { Phase3Store } from "./phase3_store";
import type { OpportunityRecord, Phase4Store } from "./phase4_store";

function makePhase4Env(role: "owner" | "manager" = "manager", hasEvidence = false, approved = false) {
  const opp: OpportunityRecord = {
    id: "opp1", title: "SOC Automation", category: "SaaS", market: "SMB",
    evidence: "", source_urls: hasEvidence ? ["https://example.com/report"] : [],
    verified_facts: [], ai_estimates: ["Est. 50 customers"], feasibility_score: 78,
    confidence_level: "medium", estimated_startup_cost_cents: 500000,
    review_status: "draft", approval_id: null,
  };
  const store: Store = {
    verifyToken: async () => ({ id: "u1", email: "user@nexora.test" }),
    getCaller: async () => ({ id: "u1", orgId: "o1", role }),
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
    listModelUsage: async () => [],
    insertModelUsage: async () => {},
    listAuditLogs: async () => [],
    audit: async () => {},
  };
  const p3: Partial<Phase3Store> = {
    getApproval: async () => ({
      id: "00000000-0000-0000-0000-000000000001", kind: "venture.investment",
      requested_by_agent_id: null, payload: {}, status: approved ? "approved" : "pending", created_at: "",
    }),
    insertApproval: async () => ({ id: "ap1" }),
    insertNotification: async () => ({ id: "n1" }),
  };
  const p4: Phase4Store = {
    listOpportunities: async () => [opp],
    getOpportunity: async () => opp,
    insertOpportunity: async () => ({ id: "opp1" }),
    updateOpportunity: async (_o, _id, patch) => { Object.assign(opp, patch); },
    listVentures: async () => [],
    insertVenture: async () => ({ id: "v1" }),
    updateVenture: async () => {},
    listBusinessPlans: async () => [],
    insertBusinessPlan: async () => ({ id: "bp1" }),
  };
  return { store, p3: p3 as Phase3Store, p4, opp };
}

const req = (method: string, path: string, body?: unknown) =>
  new Request("http://x" + path, {
    method, headers: { authorization: "Bearer good", "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });

describe("phase 4", () => {
  it("blocks submitting an opportunity without evidence", async () => {
    const { store, p3, p4 } = makePhase4Env("manager", false);
    const r = await createApp(store, { p3, p4 })(req("POST", "/opportunities/opp1/submit"));
    expect(r.status).toBe(400);
  });

  it("submits opportunity with evidence and creates investment approval", async () => {
    const { store, p3, p4, opp } = makePhase4Env("manager", true);
    const r = await createApp(store, { p3, p4 })(req("POST", "/opportunities/opp1/submit"));
    expect(r.status).toBe(200);
    expect(opp.review_status).toBe("submitted");
  });

  it("blocks manager from creating venture without approved investment", async () => {
    const { store, p3, p4 } = makePhase4Env("manager", true, false);
    const r = await createApp(store, { p3, p4 })(req("POST", "/ventures", {
      name: "Nexora SOC", approval_id: "00000000-0000-0000-0000-000000000001",
    }));
    expect(r.status).toBe(403);
  });

  it("allows venture creation once investment is approved", async () => {
    const { store, p3, p4 } = makePhase4Env("manager", true, true);
    const r = await createApp(store, { p3, p4 })(req("POST", "/ventures", {
      name: "Nexora SOC", approval_id: "00000000-0000-0000-0000-000000000001",
    }));
    expect(r.status).toBe(201);
  });
});

