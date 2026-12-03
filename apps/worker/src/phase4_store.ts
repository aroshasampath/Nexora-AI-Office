import { createClient } from "@supabase/supabase-js";
import type { Env } from "./store";

export interface OpportunityRecord {
  id: string;
  title: string;
  category: string;
  market: string;
  evidence: string;
  source_urls: string[];
  verified_facts: string[];
  ai_estimates: string[];
  feasibility_score: number;
  confidence_level: "low" | "medium" | "high";
  estimated_startup_cost_cents: number;
  review_status: "draft" | "researching" | "submitted" | "approved" | "rejected";
  approval_id: string | null;
}

export interface Phase4Store {
  listOpportunities(orgId: string): Promise<OpportunityRecord[]>;
  getOpportunity(orgId: string, id: string): Promise<OpportunityRecord | null>;
  insertOpportunity(orgId: string, o: Record<string, unknown>): Promise<{ id: string }>;
  updateOpportunity(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listVentures(orgId: string): Promise<unknown[]>;
  insertVenture(orgId: string, v: Record<string, unknown>): Promise<{ id: string }>;
  updateVenture(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listBusinessPlans(orgId: string): Promise<unknown[]>;
  insertBusinessPlan(orgId: string, bp: Record<string, unknown>): Promise<{ id: string }>;
}

export function supabasePhase4Store(env: Env): Phase4Store {
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = <T>(r: { data: T | null; error: { message: string } | null }): T => {
    if (r.error || r.data === null || r.data === undefined) throw new Error(r.error?.message ?? "db_error");
    return r.data;
  };
  const check = (r: { error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
  };

  return {
    async listOpportunities(orgId) { return must(await db.from("opportunities").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })); },
    async getOpportunity(orgId, id) { const { data } = await db.from("opportunities").select("*").eq("organization_id", orgId).eq("id", id).maybeSingle(); return data; },
    async insertOpportunity(orgId, o) { return must(await db.from("opportunities").insert({ organization_id: orgId, ...o }).select("id").single()); },
    async updateOpportunity(orgId, id, patch) { check(await db.from("opportunities").update(patch).eq("organization_id", orgId).eq("id", id)); },
    async listVentures(orgId) { return must(await db.from("ventures").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })); },
    async insertVenture(orgId, v) { return must(await db.from("ventures").insert({ organization_id: orgId, ...v }).select("id").single()); },
    async updateVenture(orgId, id, patch) { check(await db.from("ventures").update(patch).eq("organization_id", orgId).eq("id", id)); },
    async listBusinessPlans(orgId) { return must(await db.from("business_plans").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })); },
    async insertBusinessPlan(orgId, bp) { return must(await db.from("business_plans").insert({ organization_id: orgId, ...bp }).select("id").single()); },
  };
}

