import { createClient } from "@supabase/supabase-js";
import type { Env } from "./store";

export interface LeadRecord {
  id: string;
  company_name: string;
  domain: string | null;
  contact_name: string | null;
  contact_email: string | null;
  score: number;
  stage: string;
  outreach_approval_id: string | null;
  client_id: string | null;
}

export interface AssessmentRecord {
  id: string;
  client_id: string;
  title: string;
  assessment_type: string;
  authorization_ref: string;
  target_allowlist: string[];
  exclusion_list: string[];
  window_start: string | null;
  window_end: string | null;
  approval_id: string | null;
  status: string;
}

export interface Phase5Store {
  listServices(orgId: string): Promise<unknown[]>;
  insertService(orgId: string, s: Record<string, unknown>): Promise<{ id: string }>;
  listClients(orgId: string): Promise<unknown[]>;
  insertClient(orgId: string, c: Record<string, unknown>): Promise<{ id: string }>;
  listLeads(orgId: string): Promise<LeadRecord[]>;
  getLead(orgId: string, id: string): Promise<LeadRecord | null>;
  findDuplicateLead(orgId: string, companyName: string, email?: string): Promise<boolean>;
  insertLead(orgId: string, l: Record<string, unknown>): Promise<{ id: string }>;
  updateLead(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listProposals(orgId: string): Promise<unknown[]>;
  insertProposal(orgId: string, p: Record<string, unknown>): Promise<{ id: string }>;
  updateProposal(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listContracts(orgId: string): Promise<unknown[]>;
  insertContract(orgId: string, c: Record<string, unknown>): Promise<{ id: string }>;
  listAssessments(orgId: string): Promise<AssessmentRecord[]>;
  getAssessment(orgId: string, id: string): Promise<AssessmentRecord | null>;
  insertAssessment(orgId: string, a: Record<string, unknown>): Promise<{ id: string }>;
  updateAssessment(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listFindings(orgId: string, assessmentId?: string): Promise<unknown[]>;
  insertFinding(orgId: string, f: Record<string, unknown>): Promise<{ id: string }>;
  updateFinding(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
}

export function supabasePhase5Store(env: Env): Phase5Store {
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = <T>(r: { data: T | null; error: { message: string } | null }): T => {
    if (r.error || r.data === null || r.data === undefined) throw new Error(r.error?.message ?? "db_error");
    return r.data;
  };
  const check = (r: { error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
  };

  return {
    async listServices(orgId) { return must(await db.from("services").select("*").eq("organization_id", orgId).order("name")); },
    async insertService(orgId, s) { return must(await db.from("services").insert({ organization_id: orgId, ...s }).select("id").single()); },
    async listClients(orgId) { return must(await db.from("clients").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })); },
    async insertClient(orgId, c) { return must(await db.from("clients").insert({ organization_id: orgId, ...c }).select("id").single()); },
    async listLeads(orgId) { return must(await db.from("leads").select("*").eq("organization_id", orgId).order("score", { ascending: false })); },
    async getLead(orgId, id) { const { data } = await db.from("leads").select("*").eq("organization_id", orgId).eq("id", id).maybeSingle(); return data; },
    async findDuplicateLead(orgId, companyName, email) {
      let q = db.from("leads").select("id").eq("organization_id", orgId).ilike("company_name", companyName);
      if (email) q = q.ilike("contact_email", email);
      const { data } = await q.limit(1);
      return (data?.length ?? 0) > 0;
    },
    async insertLead(orgId, l) { return must(await db.from("leads").insert({ organization_id: orgId, ...l }).select("id").single()); },
    async updateLead(orgId, id, patch) { check(await db.from("leads").update(patch).eq("organization_id", orgId).eq("id", id)); },
    async listProposals(orgId) { return must(await db.from("proposals").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })); },
    async insertProposal(orgId, p) { return must(await db.from("proposals").insert({ organization_id: orgId, ...p }).select("id").single()); },
    async updateProposal(orgId, id, patch) { check(await db.from("proposals").update(patch).eq("organization_id", orgId).eq("id", id)); },
    async listContracts(orgId) { return must(await db.from("contracts").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })); },
    async insertContract(orgId, c) { return must(await db.from("contracts").insert({ organization_id: orgId, ...c }).select("id").single()); },
    async listAssessments(orgId) { return must(await db.from("security_assessments").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })); },
    async getAssessment(orgId, id) { const { data } = await db.from("security_assessments").select("*").eq("organization_id", orgId).eq("id", id).maybeSingle(); return data; },
    async insertAssessment(orgId, a) { return must(await db.from("security_assessments").insert({ organization_id: orgId, ...a }).select("id").single()); },
    async updateAssessment(orgId, id, patch) { check(await db.from("security_assessments").update(patch).eq("organization_id", orgId).eq("id", id)); },
    async listFindings(orgId, assessmentId) {
      let q = db.from("findings").select("*").eq("organization_id", orgId);
      if (assessmentId) q = q.eq("assessment_id", assessmentId);
      return must(await q.order("created_at", { ascending: false }));
    },
    async insertFinding(orgId, f) { return must(await db.from("findings").insert({ organization_id: orgId, ...f }).select("id").single()); },
    async updateFinding(orgId, id, patch) { check(await db.from("findings").update(patch).eq("organization_id", orgId).eq("id", id)); },
  };
}

