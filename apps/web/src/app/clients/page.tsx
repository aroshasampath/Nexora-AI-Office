"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Client { id: string; company_name: string; contact_email: string | null; status: string }
interface Assessment {
  id: string;
  title: string;
  assessment_type: string;
  authorization_ref: string;
  target_allowlist: string[];
  status: string;
}

export default function ClientsSecurityPage() {
  const router = useRouter();
  const [clients, setClients] = useState<Client[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [clientId, setClientId] = useState("");
  const [title, setTitle] = useState("");
  const [authRef, setAuthRef] = useState("");
  const [targets, setTargets] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [c, a] = await Promise.all([
        apiFetch<Client[]>("/clients"),
        apiFetch<Assessment[]>("/security-assessments"),
      ]);
      setClients(c);
      setAssessments(a);
      if (!clientId && c[0]) setClientId(c[0].id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router, clientId]);

  useEffect(() => { void load(); }, [load]);

  const createAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const now = new Date();
    const end = new Date(now.getTime() + 7 * 24 * 3600_000);
    try {
      await apiFetch("/security-assessments", {
        method: "POST",
        body: JSON.stringify({
          client_id: clientId,
          title,
          assessment_type: "vapt",
          authorization_ref: authRef,
          target_allowlist: targets.split(",").map((s) => s.trim()).filter(Boolean),
          window_start: now.toISOString(),
          window_end: end.toISOString(),
        }),
      });
      setTitle(""); setAuthRef(""); setTargets("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const beginAssessment = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/security-assessments/${id}/begin`, { method: "POST" });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Clients &amp; Authorized Security Operations</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}

      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Clients</h2>
        {clients.length === 0 ? <p style={{ color: "var(--muted)", margin: 0 }}>No clients yet. Convert a qualified lead in CRM.</p> : (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {clients.map((c) => <span key={c.id} className="badge ok">{c.company_name} ({c.status})</span>)}
          </div>
        )}
      </div>

      <form onSubmit={createAssessment} className="card" style={{ marginBottom: 20, display: "grid", gap: 10 }}>
        <strong style={{ fontSize: 15 }}>Schedule Authorized VAPT / Security Assessment</strong>
        <div className="grid">
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Client
            <select required value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">Select client...</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}
            </select>
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Title <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Web App VAPT" />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Authorization Ref <input required value={authRef} onChange={(e) => setAuthRef(e.target.value)} placeholder="Signed SOW / Auth ID" />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Target Allowlist (comma-separated) <input required value={targets} onChange={(e) => setTargets(e.target.value)} placeholder="app.client.com" />
          </label>
        </div>
        <div><button className="btn primary" type="submit" disabled={!clientId}>Create &amp; Request Owner Approval</button></div>
      </form>

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Security Assessments</h2>
        {assessments.length === 0 ? <p style={{ color: "var(--muted)", margin: 0 }}>No security assessments created.</p> : (
          <div style={{ display: "grid", gap: 10 }}>
            {assessments.map((a) => (
              <div key={a.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                <div>
                  <strong>{a.title}</strong> <span className="badge">{a.assessment_type}</span>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>
                    Auth: {a.authorization_ref || "MISSING"} · Allowlist: {a.target_allowlist.join(", ") || "NONE"}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className={`badge ${a.status === "in_progress" ? "ok" : "warn"}`}>{a.status}</span>
                  {a.status === "draft" && (
                    <button type="button" className="btn primary" onClick={() => beginAssessment(a.id)}>Begin (Requires Approval)</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Shell>
  );
}

