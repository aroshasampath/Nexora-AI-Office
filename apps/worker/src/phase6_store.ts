import { createClient } from "@supabase/supabase-js";
import type { Env } from "./store";

export interface InvoiceRecord {
  id: string;
  client_id: string;
  invoice_number: string;
  amount_cents: number;
  status: string;
}

export interface ExpenseRecord {
  id: string;
  category: string;
  description: string;
  amount_cents: number;
  status: string;
  approval_id: string | null;
}

export interface Phase6Store {
  updateOrgSettings(orgId: string, patch: Partial<{ name: string; timezone: string }>): Promise<void>;
  listBudgets(orgId: string): Promise<unknown[]>;
  insertBudget(orgId: string, b: Record<string, unknown>): Promise<{ id: string }>;
  listInvoices(orgId: string): Promise<InvoiceRecord[]>;
  insertInvoice(orgId: string, inv: Record<string, unknown>): Promise<{ id: string }>;
  updateInvoice(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listExpenses(orgId: string): Promise<ExpenseRecord[]>;
  getExpense(orgId: string, id: string): Promise<ExpenseRecord | null>;
  insertExpense(orgId: string, exp: Record<string, unknown>): Promise<{ id: string }>;
  updateExpense(orgId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  listCampaigns(orgId: string): Promise<unknown[]>;
  insertCampaign(orgId: string, c: Record<string, unknown>): Promise<{ id: string }>;
}

export function supabasePhase6Store(env: Env): Phase6Store {
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = <T>(r: { data: T | null; error: { message: string } | null }): T => {
    if (r.error || r.data === null || r.data === undefined) throw new Error(r.error?.message ?? "db_error");
    return r.data;
  };
  const check = (r: { error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
  };

  return {
    async updateOrgSettings(orgId, patch) { check(await db.from("organizations").update(patch).eq("id", orgId)); },
    async listBudgets(orgId) { return must(await db.from("budgets").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })); },
    async insertBudget(orgId, b) { return must(await db.from("budgets").insert({ organization_id: orgId, ...b }).select("id").single()); },
    async listInvoices(orgId) { return must(await db.from("invoices").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })); },
    async insertInvoice(orgId, inv) { return must(await db.from("invoices").insert({ organization_id: orgId, ...inv }).select("id").single()); },
    async updateInvoice(orgId, id, patch) { check(await db.from("invoices").update(patch).eq("organization_id", orgId).eq("id", id)); },
    async listExpenses(orgId) { return must(await db.from("expenses").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })); },
    async getExpense(orgId, id) { const { data } = await db.from("expenses").select("*").eq("organization_id", orgId).eq("id", id).maybeSingle(); return data; },
    async insertExpense(orgId, exp) { return must(await db.from("expenses").insert({ organization_id: orgId, ...exp }).select("id").single()); },
    async updateExpense(orgId, id, patch) { check(await db.from("expenses").update(patch).eq("organization_id", orgId).eq("id", id)); },
    async listCampaigns(orgId) { return must(await db.from("marketing_campaigns").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })); },
    async insertCampaign(orgId, c) { return must(await db.from("marketing_campaigns").insert({ organization_id: orgId, ...c }).select("id").single()); },
  };
}

