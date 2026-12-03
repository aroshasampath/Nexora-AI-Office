import { describe, it, expect } from "vitest";
import { createApp } from "./app";
import type { Store } from "./store";
import type { Phase3Store } from "./phase3_store";
import type { AssessmentRecord, LeadRecord, Phase5Store } from "./phase5_store";

function makePhase5Env(opts: { dupLead?: boolean; outreachApproved?: boolean; vaptAuth?: boolean; vaptApproved?: boolean } = {}) {
  const lead: LeadRecord = {
    id: "l1", company_name: "Acme Corp", domain: "acme.com", contact_name: "Bob",
    contact_email: "bob@acme.com", score: 80, stage: "qualified",
    outreach_approval_id: opts.outreachApproved ? "ap-out" : null, client_id: null,
  };
  const now = Date.now();
  const asmt: AssessmentRecord = {
    id: "as1", client_id: "c1", title: "Acme Web VAPT", assessment_type: "vapt",
    authorization_ref: opts.vaptAuth ? "AUTH-2026-001" : "",
    target_allowlist: opts.vaptAuth ? ["app.acme.com"] : [],
    exclusion_list: ["prod-db.acme.com"],
    window_start: new Date(now - 3600_000).toISOString(),
    window_end: new Date(now + 3600_000).toISOString(),
    approval_id: "ap-vapt",
    status: "draft",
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
    listModelUsage: async () => [],
    insertModelUsage: async () => {},
    listAuditLogs: async () => [],
    audit: async () => {},
  };

  const p3: Partial<Phase3Store> = {
    getApproval: async (_o, id) => ({
      id, kind: "check", requested_by_agent_id: null, payload: {},
      status: (id === "ap-out" && opts.outreachApproved) || (id === "ap-vapt" && opts.vaptApproved) ? "approved" : "pending",
      created_at: "",
    }),
    insertApproval: async () => ({ id: "ap1" }),
    insertNotification: async () => ({ id: "n1" }),
  };

  const p5: Phase5Store = {
    listServices: async () => [],
    insertService: async () => ({ id: "s1" }),
    listClients: async () => [],
    insertClient: async () => ({ id: "c1" }),
    listLeads: async () => [lead],
    getLead: async () => lead,
    findDuplicateLead: async () => opts.dupLead ?? false,
    insertLead: async () => ({ id: "l1" }),
    updateLead: async (_o, _id, patch) => { Object.assign(lead, patch); },
    listProposals: async () => [],
    insertProposal: async () => ({ id: "pr1" }),
    updateProposal: async () => {},
    listContracts: async () => [],
    insertContract: async () => ({ id: "ct1" }),
    listAssessments: async () => [asmt],
    getAssessment: async () => asmt,
    insertAssessment: async () => ({ id: "as1" }),
    updateAssessment: async (_o, _id, patch) => { Object.assign(asmt, patch); },
    listFindings: async () => [],
    insertFinding: async () => ({ id: "f1" }),
    updateFinding: async () => {},
  };

  return { store, p3: p3 as Phase3Store, p5, asmt, lead };
}

const req = (method: string, path: string, body?: unknown) =>
  new Request("http://x" + path, {
    method, headers: { authorization: "Bearer good", "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });

describe("phase 5", () => {
  it("rejects duplicate leads with 409", async () => {
    const { store, p3, p5 } = makePhase5Env({ dupLead: true });
    const r = await createApp(store, { p3, p5 })(req("POST", "/leads", { company_name: "Acme Corp", contact_email: "bob@acme.com" }));
    expect(r.status).toBe(409);
  });

  it("blocks external outreach without Owner approval", async () => {
    const { store, p3, p5 } = makePhase5Env({ outreachApproved: false });
    const r = await createApp(store, { p3, p5 })(req("POST", "/leads/l1/send-outreach"));
    expect(r.status).toBe(403);
  });

  it("blocks VAPT without documented authorization & scope", async () => {
    const { store, p3, p5 } = makePhase5Env({ vaptAuth: false, vaptApproved: true });
    const r = await createApp(store, { p3, p5 })(req("POST", "/security-assessments/as1/begin"));
    expect(r.status).toBe(400);
  });

  it("allows VAPT when authorized, scoped, in window, and approved", async () => {
    const { store, p3, p5, asmt } = makePhase5Env({ vaptAuth: true, vaptApproved: true });
    const r = await createApp(store, { p3, p5 })(req("POST", "/security-assessments/as1/begin"));
    expect(r.status).toBe(200);
    expect(asmt.status).toBe("in_progress");
  });
});

