"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Summary {
  invoiced_cents: number;
  paid_revenue_cents: number;
  paid_expense_cents: number;
  net_profit_cents: number;
  total_tasks: number;
  completed_tasks: number;
  total_ventures: number;
  total_clients: number;
  total_ai_tokens: number;
}

export default function ReportsPage() {
  const router = useRouter();
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await apiFetch<Summary>("/reports/summary"));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Executive Reports</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}
      {!data ? (
        <p style={{ color: "var(--muted)" }}>Loading real-time metrics...</p>
      ) : (
        <div className="grid">
          <div className="card"><div style={{ color: "var(--muted)", fontSize: 12 }}>PAID REVENUE</div><div style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>{usd(data.paid_revenue_cents)}</div></div>
          <div className="card"><div style={{ color: "var(--muted)", fontSize: 12 }}>PAID EXPENSES</div><div style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>{usd(data.paid_expense_cents)}</div></div>
          <div className="card"><div style={{ color: "var(--muted)", fontSize: 12 }}>NET PROFIT</div><div style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>{usd(data.net_profit_cents)}</div></div>
          <div className="card"><div style={{ color: "var(--muted)", fontSize: 12 }}>TASKS COMPLETED</div><div style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>{data.completed_tasks} / {data.total_tasks}</div></div>
          <div className="card"><div style={{ color: "var(--muted)", fontSize: 12 }}>VENTURES</div><div style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>{data.total_ventures}</div></div>
          <div className="card"><div style={{ color: "var(--muted)", fontSize: 12 }}>CLIENTS</div><div style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>{data.total_clients}</div></div>
          <div className="card"><div style={{ color: "var(--muted)", fontSize: 12 }}>AI TOKENS USED</div><div style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>{data.total_ai_tokens.toLocaleString()}</div></div>
        </div>
      )}
    </Shell>
  );
}

