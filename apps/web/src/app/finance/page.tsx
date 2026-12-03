"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Client { id: string; company_name: string }
interface Invoice { id: string; invoice_number: string; amount_cents: number; status: string }
interface Expense { id: string; category: string; description: string; amount_cents: number; status: string }

export default function FinancePage() {
  const router = useRouter();
  const [clients, setClients] = useState<Client[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [clientId, setClientId] = useState("");
  const [invNum, setInvNum] = useState("");
  const [invAmount, setInvAmount] = useState(0);
  const [expCat, setExpCat] = useState("Cloud");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [c, inv, exp] = await Promise.all([
        apiFetch<Client[]>("/clients"),
        apiFetch<Invoice[]>("/invoices"),
        apiFetch<Expense[]>("/expenses"),
      ]);
      setClients(c);
      setInvoices(inv);
      setExpenses(exp);
      if (!clientId && c[0]) setClientId(c[0].id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router, clientId]);

  useEffect(() => { void load(); }, [load]);

  const createInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/invoices", {
        method: "POST",
        body: JSON.stringify({ client_id: clientId, invoice_number: invNum, amount_cents: Math.round(Number(invAmount) * 100) }),
      });
      setInvNum(""); setInvAmount(0);
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const createExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/expenses", {
        method: "POST",
        body: JSON.stringify({ category: expCat, description: expDesc, amount_cents: Math.round(Number(expAmount) * 100) }),
      });
      setExpDesc(""); setExpAmount(0);
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const postAction = async (path: string) => {
    setError(null);
    try {
      await apiFetch(path, { method: "POST" });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Finance &amp; Accounting</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}

      <div className="grid" style={{ marginBottom: 20 }}>
        <form onSubmit={createInvoice} className="card" style={{ display: "grid", gap: 8 }}>
          <strong>Create Client Invoice</strong>
          <select required value={clientId} onChange={(e) => setClientId(e.target.value)}>
            <option value="">Select client...</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}
          </select>
          <input required placeholder="Invoice # (e.g. INV-001)" value={invNum} onChange={(e) => setInvNum(e.target.value)} />
          <input required type="number" min={0} step="0.01" placeholder="Amount (USD)" value={invAmount} onChange={(e) => setInvAmount(Number(e.target.value))} />
          <button className="btn primary" type="submit" disabled={!clientId}>Create Invoice</button>
        </form>

        <form onSubmit={createExpense} className="card" style={{ display: "grid", gap: 8 }}>
          <strong>Request Expense Payment (Owner Approval Required)</strong>
          <input required placeholder="Category" value={expCat} onChange={(e) => setExpCat(e.target.value)} />
          <input required placeholder="Description" value={expDesc} onChange={(e) => setExpDesc(e.target.value)} />
          <input required type="number" min={0} step="0.01" placeholder="Amount (USD)" value={expAmount} onChange={(e) => setExpAmount(Number(e.target.value))} />
          <button className="btn primary" type="submit">Submit Expense for Approval</button>
        </form>
      </div>

      <div className="grid">
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Invoices</h2>
          {invoices.length === 0 ? <p style={{ color: "var(--muted)" }}>No invoices yet.</p> : invoices.map((i) => (
            <div key={i.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
              <span><strong>{i.invoice_number}</strong> · ${(i.amount_cents / 100).toFixed(2)}</span>
              <div style={{ display: "flex", gap: 6 }}>
                <span className={`badge ${i.status === "paid" ? "ok" : "warn"}`}>{i.status}</span>
                {i.status !== "paid" && <button type="button" className="btn" onClick={() => postAction(`/invoices/${i.id}/mark-paid`)}>Mark Paid</button>}
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Expenses</h2>
          {expenses.length === 0 ? <p style={{ color: "var(--muted)" }}>No expenses recorded.</p> : expenses.map((e) => (
            <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
              <span><strong>{e.category}</strong> ({e.description}) · ${(e.amount_cents / 100).toFixed(2)}</span>
              <div style={{ display: "flex", gap: 6 }}>
                <span className={`badge ${e.status === "paid" ? "ok" : "warn"}`}>{e.status}</span>
                {e.status === "pending_approval" && <button type="button" className="btn" onClick={() => postAction(`/expenses/${e.id}/pay`)}>Pay (If Approved)</button>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

