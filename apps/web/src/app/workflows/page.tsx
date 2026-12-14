"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Workflow { id: string; name: string; slug: string; requires_approval: boolean }
interface WorkflowRun { id: string; workflow_id: string; status: string; current_step: number }

export default function WorkflowsPage() {
  const router = useRouter();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [requiresApproval, setRequiresApproval] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [w, r] = await Promise.all([apiFetch<Workflow[]>("/workflows"), apiFetch<WorkflowRun[]>("/workflow-runs")]);
      setWorkflows(w);
      setRuns(r);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const createWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/workflows", {
        method: "POST",
        body: JSON.stringify({
          name, slug, requires_approval: requiresApproval,
          steps: [{ name: "Prepare" }, { name: "Execute", requires_approval: requiresApproval }],
        }),
      });
      setName(""); setSlug("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const startRun = async (workflowId: string) => {
    setError(null);
    try {
      await apiFetch("/workflow-runs", { method: "POST", body: JSON.stringify({ workflow_id: workflowId }) });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const advanceRun = async (runId: string) => {
    setError(null);
    try {
      await apiFetch(`/workflow-runs/${runId}/advance`, { method: "POST" });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Workflows</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}

      <form onSubmit={createWorkflow} className="card" style={{ marginBottom: 16, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <input required placeholder="Workflow name" value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
        <input required pattern="[a-z0-9-]{2,40}" placeholder="slug-name" value={slug} onChange={(e) => setSlug(e.target.value)} style={{ maxWidth: 160 }} />
        <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13 }}>
          <input type="checkbox" checked={requiresApproval} onChange={(e) => setRequiresApproval(e.target.checked)} style={{ width: "auto" }} />
          Owner Approval
        </label>
        <button className="btn primary" type="submit">Create Workflow</button>
      </form>

      <div className="grid">
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Definitions</h2>
          {workflows.length === 0 ? <p style={{ color: "var(--muted)" }}>No workflows yet.</p> : workflows.map((w) => (
            <div key={w.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
              <span><strong>{w.name}</strong> <code style={{ fontSize: 12 }}>({w.slug})</code></span>
              <button type="button" className="btn" onClick={() => startRun(w.id)}>Start Run</button>
            </div>
          ))}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Runs</h2>
          {runs.length === 0 ? <p style={{ color: "var(--muted)" }}>No workflow runs yet.</p> : runs.map((r) => (
            <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
              <span>Step {r.current_step} · <span className={`badge ${r.status === "completed" ? "ok" : r.status === "waiting_approval" ? "warn" : ""}`}>{r.status}</span></span>
              {r.status === "running" && <button type="button" className="btn" onClick={() => advanceRun(r.id)}>Advance</button>}
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

