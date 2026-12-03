"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Venture { id: string; name: string; description: string; status: string; budget_cents: number }

export default function VenturesPage() {
  const router = useRouter();
  const [ventures, setVentures] = useState<Venture[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [budgetDollars, setBudgetDollars] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setVentures(await apiFetch<Venture[]>("/ventures"));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const createVenture = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/ventures", {
        method: "POST",
        body: JSON.stringify({ name, description, budget_cents: Math.round(Number(budgetDollars) * 100) }),
      });
      setName(""); setDescription(""); setBudgetDollars(0);
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const setStatus = async (id: string, status: string) => {
    await apiFetch(`/ventures/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
    await load();
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Business Ventures</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}

      <form onSubmit={createVenture} className="card" style={{ marginBottom: 20, display: "grid", gap: 10 }}>
        <div className="grid">
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Venture Name <input required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Initial Budget (USD) <input type="number" min={0} value={budgetDollars} onChange={(e) => setBudgetDollars(Number(e.target.value))} />
          </label>
        </div>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Description <input value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div><button className="btn primary" type="submit">Create Approved Venture</button></div>
      </form>

      <div style={{ display: "grid", gap: 12 }}>
        {ventures.length === 0 ? <div className="card">No active ventures yet.</div> : ventures.map((v) => (
          <div key={v.id} className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div>
              <strong>{v.name}</strong> <span className="badge">${(v.budget_cents / 100).toFixed(2)}</span>
              {v.description && <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>{v.description}</div>}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span className={`badge ${v.status === "launched" ? "ok" : "warn"}`}>{v.status}</span>
              {v.status === "planning" && <button type="button" className="btn" onClick={() => setStatus(v.id, "building")}>Start Building</button>}
              {v.status === "building" && <button type="button" className="btn primary" onClick={() => setStatus(v.id, "launched")}>Launch</button>}
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

