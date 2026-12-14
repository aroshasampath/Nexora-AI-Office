"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Approval { id: string; kind: string; status: string; payload: Record<string, unknown>; created_at: string }

export default function ApprovalsPage() {
  const router = useRouter();
  const [items, setItems] = useState<Approval[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await apiFetch<Approval[]>("/approvals"));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const decide = async (id: string, decision: "approved" | "rejected") => {
    setError(null);
    try {
      await apiFetch(`/approvals/${id}/decide`, { method: "POST", body: JSON.stringify({ decision }) });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Owner Approval Center</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}
      <div style={{ display: "grid", gap: 10 }}>
        {items.length === 0 ? <div className="card">No approval requests.</div> : items.map((a) => (
          <div key={a.id} className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div>
              <strong>{a.kind}</strong> <span className={`badge ${a.status === "approved" ? "ok" : a.status === "pending" ? "warn" : "danger"}`}>{a.status}</span>
              <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 6, display: "flex", flexWrap: "wrap", gap: 8 }}>
                {Object.entries(a.payload).map(([k, v]) => (
                  <span key={k} className="badge">{k}: {typeof v === "object" ? JSON.stringify(v) : String(v)}</span>
                ))}
              </div>
            </div>
            {a.status === "pending" && (
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn primary" onClick={() => decide(a.id, "approved")}>Approve</button>
                <button type="button" className="btn danger" onClick={() => decide(a.id, "rejected")}>Reject</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </Shell>
  );
}

