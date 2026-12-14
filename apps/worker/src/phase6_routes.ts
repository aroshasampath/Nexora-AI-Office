import { z } from "zod";
import { encryptSecret } from "./crypto";
import type { Caller, Store } from "./store";
import type { Phase3Store } from "./phase3_store";
import type { Phase4Store } from "./phase4_store";
import type { Phase5Store } from "./phase5_store";
import type { Phase6Store } from "./phase6_store";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const err = (status: number, code: string, message?: string) =>
  json({ error: { code, message: message ?? code } }, status);

const BudgetInput = z.object({
  scope_type: z.enum(["organization", "department", "venture", "project"]),
  scope_id: z.string().uuid().optional(),
  period: z.string().trim().min(2).max(40).default("monthly"),
  limit_cents: z.number().int().min(0),
}).strict();

const InvoiceInput = z.object({
  client_id: z.string().uuid(),
  contract_id: z.string().uuid().optional(),
  invoice_number: z.string().trim().min(2).max(40),
  amount_cents: z.number().int().min(0),
  due_date: z.string().optional(),
}).strict();

const ExpenseInput = z.object({
  category: z.string().trim().min(2).max(80),
  description: z.string().max(500).default(""),
  amount_cents: z.number().int().min(0),
  department_id: z.string().uuid().optional(),
  venture_id: z.string().uuid().optional(),
}).strict();

const CampaignInput = z.object({
  title: z.string().trim().min(2).max(120),
  channel: z.string().trim().min(2).max(60),
  budget_cents: z.number().int().min(0).default(0),
  venture_id: z.string().uuid().optional(),
}).strict();

const SettingsInput = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  timezone: z.string().trim().min(1).max(60).optional(),
}).strict();

const ByokInput = z.object({
  gemini_api_key: z.string().trim().min(10).max(300),
  default_model: z.string().trim().min(3).max(80).default("gemini-3.5-flash-lite"),
}).strict();

async function body<T>(req: Request, schema: z.ZodType<T>): Promise<{ ok: true; data: T } | { ok: false; res: Response }> {
  let raw: unknown;
  try { raw = await req.json(); } catch { return { ok: false, res: err(400, "invalid_json") }; }
  const r = schema.safeParse(raw);
  return r.success ? { ok: true, data: r.data } : { ok: false, res: err(400, "validation_failed", r.error.message) };
}

export async function handlePhase6Routes(
  store: Store,
  p3: Phase3Store | undefined,
  p4: Phase4Store | undefined,
  p5: Phase5Store | undefined,
  p6: Phase6Store,
  c: Caller,
  req: Request,
  url: URL,
  byokEncryptionKey?: string,
): Promise<Response | null> {
  const { pathname: p } = url;
  const m = req.method;
  const canManage = c.role === "owner" || c.role === "admin" || c.role === "manager";

  if (p === "/budgets" && m === "GET") return json({ data: await p6.listBudgets(c.orgId) });
  if (p === "/invoices" && m === "GET") return json({ data: await p6.listInvoices(c.orgId) });
  if (p === "/expenses" && m === "GET") return json({ data: await p6.listExpenses(c.orgId) });
  if (p === "/campaigns" && m === "GET") return json({ data: await p6.listCampaigns(c.orgId) });

  if (p === "/reports/summary" && m === "GET") {
    const [invoices, expenses, tasks, usage, ventures, clients] = await Promise.all([
      p6.listInvoices(c.orgId),
      p6.listExpenses(c.orgId),
      store.listTasks(c.orgId),
      store.listModelUsage(c.orgId, 500) as Promise<Array<{ input_tokens: number; output_tokens: number }>>,
      p4 ? p4.listVentures(c.orgId) : Promise.resolve([]),
      p5 ? p5.listClients(c.orgId) : Promise.resolve([]),
    ]);
    const invoicedCents = invoices.reduce((s, i) => s + i.amount_cents, 0);
    const paidRevenueCents = invoices.filter((i) => i.status === "paid").reduce((s, i) => s + i.amount_cents, 0);
    const paidExpenseCents = expenses.filter((e) => e.status === "paid").reduce((s, e) => s + e.amount_cents, 0);
    const totalTokens = usage.reduce((s, u) => s + (u.input_tokens ?? 0) + (u.output_tokens ?? 0), 0);
    return json({
      data: {
        invoiced_cents: invoicedCents,
        paid_revenue_cents: paidRevenueCents,
        paid_expense_cents: paidExpenseCents,
        net_profit_cents: paidRevenueCents - paidExpenseCents,
        total_tasks: tasks.length,
        completed_tasks: tasks.filter((t) => t.status === "completed").length,
        total_ventures: ventures.length,
        total_clients: clients.length,
        total_ai_tokens: totalTokens,
      },
    });
  }

  if (p === "/office/settings" && m === "PATCH") {
    if (c.role !== "owner") return err(403, "owner_only");
    const b = await body(req, SettingsInput); if (!b.ok) return b.res;
    await p6.updateOrgSettings(c.orgId, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "office.settings.update", entity_type: "organization", entity_id: c.orgId, after: b.data });
    return json({ data: b.data });
  }

  if (p === "/office/byok" && m === "GET") {
    if (c.role !== "owner") return err(403, "owner_only");
    const sec = await store.getOrgGeminiSecret?.(c.orgId);
    return json({
      data: {
        configured: Boolean(sec?.gemini_api_key_enc),
        last4: sec?.gemini_key_last4 ?? null,
        default_model: sec?.default_model ?? "gemini-3.5-flash-lite",
      },
    });
  }

  if (p === "/office/byok" && m === "PUT") {
    if (c.role !== "owner") return err(403, "owner_only");
    const b = await body(req, ByokInput); if (!b.ok) return b.res;
    const enc = await encryptSecret(b.data.gemini_api_key, byokEncryptionKey);
    const last4 = b.data.gemini_api_key.slice(-4);
    await store.setOrgGeminiSecret?.(c.orgId, {
      gemini_api_key_enc: enc,
      gemini_key_last4: last4,
      default_model: b.data.default_model,
      updated_by: c.id,
    });
    await store.audit(c.orgId, { actor_id: c.id, action: "office.byok.update", entity_type: "organization", entity_id: c.orgId, after: { last4, default_model: b.data.default_model } });
    return json({ data: { configured: true, last4, default_model: b.data.default_model } });
  }

  if (p === "/office/byok" && m === "DELETE") {
    if (c.role !== "owner") return err(403, "owner_only");
    await store.deleteOrgGeminiSecret?.(c.orgId);
    await store.audit(c.orgId, { actor_id: c.id, action: "office.byok.delete", entity_type: "organization", entity_id: c.orgId });
    return json({ data: { configured: false } });
  }

  if (p === "/budgets" && m === "POST") {
    if (c.role !== "owner" && c.role !== "admin") return err(403, "forbidden");
    const b = await body(req, BudgetInput); if (!b.ok) return b.res;
    const row = await p6.insertBudget(c.orgId, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "budget.create", entity_type: "budget", entity_id: row.id, after: b.data });
    return json({ data: row }, 201);
  }

  if (p === "/invoices" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, InvoiceInput); if (!b.ok) return b.res;
    const row = await p6.insertInvoice(c.orgId, b.data);
    await store.audit(c.orgId, { actor_id: c.id, action: "invoice.create", entity_type: "invoice", entity_id: row.id });
    return json({ data: row }, 201);
  }

  const paidInv = /^\/invoices\/([^/]+)\/mark-paid$/.exec(p);
  if (paidInv && m === "POST") {
    if (c.role !== "owner" && c.role !== "admin") return err(403, "forbidden");
    await p6.updateInvoice(c.orgId, paidInv[1]!, { status: "paid", paid_at: new Date().toISOString() });
    await store.audit(c.orgId, { actor_id: c.id, action: "invoice.paid", entity_type: "invoice", entity_id: paidInv[1]! });
    return json({ data: { id: paidInv[1]!, status: "paid" } });
  }

  // Expenses require explicit Owner approval before payment
  if (p === "/expenses" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, ExpenseInput); if (!b.ok) return b.res;
    let approvalId: string | undefined;
    if (p3) {
      const appr = await p3.insertApproval(c.orgId, {
        kind: "finance.payment",
        payload: { category: b.data.category, description: b.data.description, amount_cents: b.data.amount_cents },
      });
      approvalId = appr.id;
      await p3.insertNotification(c.orgId, {
        kind: "payment_approval",
        title: `Payment approval needed: $${(b.data.amount_cents / 100).toFixed(2)}`,
        body: b.data.description || b.data.category,
        entity_type: "approval",
        entity_id: appr.id,
      });
    }
    const row = await p6.insertExpense(c.orgId, { ...b.data, status: "pending_approval", approval_id: approvalId });
    await store.audit(c.orgId, { actor_id: c.id, action: "expense.create", entity_type: "expense", entity_id: row.id });
    return json({ data: { id: row.id, approval_id: approvalId } }, 201);
  }

  const payExp = /^\/expenses\/([^/]+)\/pay$/.exec(p);
  if (payExp && m === "POST") {
    if (c.role !== "owner" && c.role !== "admin") return err(403, "forbidden");
    const exp = await p6.getExpense(c.orgId, payExp[1]!);
    if (!exp) return err(404, "not_found");
    if (!exp.approval_id || !p3) return err(403, "owner_approval_required");
    const appr = await p3.getApproval(c.orgId, exp.approval_id);
    if (!appr || appr.status !== "approved") return err(403, "owner_approval_required");

    await p6.updateExpense(c.orgId, exp.id, { status: "paid" });
    await store.audit(c.orgId, { actor_id: c.id, action: "expense.paid", entity_type: "expense", entity_id: exp.id });
    return json({ data: { id: exp.id, status: "paid" } });
  }

  if (p === "/campaigns" && m === "POST") {
    if (!canManage) return err(403, "forbidden");
    const b = await body(req, CampaignInput); if (!b.ok) return b.res;
    let approvalId: string | undefined;
    if (b.data.budget_cents > 0 && p3) {
      const appr = await p3.insertApproval(c.orgId, {
        kind: "finance.purchase",
        payload: { campaign: b.data.title, budget_cents: b.data.budget_cents },
      });
      approvalId = appr.id;
    }
    const row = await p6.insertCampaign(c.orgId, {
      ...b.data,
      status: b.data.budget_cents > 0 ? "pending_approval" : "draft",
      approval_id: approvalId,
    });
    return json({ data: { id: row.id, approval_id: approvalId } }, 201);
  }

  return null;
}

