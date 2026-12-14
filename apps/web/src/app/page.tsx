"use client";

import Link from "next/link";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Org {
  id: string;
  name: string;
  timezone: string;
  global_stop: boolean;
  autonomy_paused: boolean;
}

export default function OverviewPage() {
  const router = useRouter();
  const [org, setOrg] = useState<Org | null>(null);
  const [deptCount, setDeptCount] = useState(0);
  const [empCount, setEmpCount] = useState(0);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [orgName, setOrgName] = useState("Nexora AI Office");
  const [timezone, setTimezone] = useState("UTC");
  const [tickMsg, setTickMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [o, depts, emps, apprs] = await Promise.all([
        apiFetch<Org>("/office"),
        apiFetch<unknown[]>("/departments"),
        apiFetch<unknown[]>("/employees"),
        apiFetch<Array<{ status: string }>>("/approvals"),
      ]);
      setOrg(o);
      setDeptCount(depts.length);
      setEmpCount(emps.length);
      setPendingApprovals(apprs.filter((a) => a.status === "pending").length);
      setNeedsBootstrap(false);
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.status === 401) { router.push("/login"); return; }
        if (e.code === "no_organization") { setNeedsBootstrap(true); return; }
      }
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const bootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/office/bootstrap", {
        method: "POST",
        body: JSON.stringify({ organization_name: orgName, timezone }),
      });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const toggleFlag = async (patch: Partial<Pick<Org, "global_stop" | "autonomy_paused">>) => {
    setError(null);
    try {
      await apiFetch("/office/flags", { method: "PATCH", body: JSON.stringify(patch) });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const runTick = async () => {
    setError(null);
    try {
      const res = await apiFetch<{ agentsUpdated: number; tasksCreated: number; skipped?: string }>("/cron/tick", { method: "POST" });
      setTickMsg(res.skipped ? `Skipped (${res.skipped})` : `Updated ${res.agentsUpdated} agents, queued ${res.tasksCreated} tasks.`);
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Office Overview</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}
      {loading && <p style={{ color: "var(--muted)" }}>Loading organization state...</p>}

      {!loading && needsBootstrap && (
        <form onSubmit={bootstrap} className="card" style={{ maxWidth: 460, display: "grid", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Initialize Your Organization</h2>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
            Sets you as Human Owner and seeds the 10 core departments and Cybersecurity business units.
          </p>
          <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
            Organization Name
            <input required value={orgName} onChange={(e) => setOrgName(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
            Timezone (IANA)
            <input required value={timezone} onChange={(e) => setTimezone(e.target.value)} />
          </label>
          <button className="btn primary" type="submit">Create Organization</button>
        </form>
      )}

      {!loading && org && (
        <div style={{ display: "grid", gap: 20 }}>
          <div className="grid">
            <div className="card">
              <div style={{ color: "var(--muted)", fontSize: 12 }}>ORGANIZATION</div>
              <div style={{ fontSize: 20, fontWeight: 600, marginTop: 6 }}>{org.name}</div>
              <div style={{ color: "var(--muted)", fontSize: 13, marginTop: 4 }}>Timezone: {org.timezone}</div>
            </div>
            <div className="card">
              <div style={{ color: "var(--muted)", fontSize: 12 }}>DEPARTMENTS</div>
              <div style={{ fontSize: 28, fontWeight: 700, marginTop: 6 }}>{deptCount}</div>
            </div>
            <div className="card">
              <div style={{ color: "var(--muted)", fontSize: 12 }}>AI EMPLOYEES</div>
              <div style={{ fontSize: 28, fontWeight: 700, marginTop: 6 }}>{empCount}</div>
            </div>
            <div className="card">
              <div style={{ color: "var(--muted)", fontSize: 12 }}>PENDING APPROVALS</div>
              <div style={{ fontSize: 28, fontWeight: 700, marginTop: 6 }}>{pendingApprovals}</div>
            </div>
          </div>

          <div className="card" style={{ display: "grid", gap: 12 }}>
            <strong>Quick Actions</strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <Link href="/employees" className="btn primary">+ Hire AI Employee</Link>
              <Link href="/conversations" className="btn">Open Team Chat</Link>
              <Link href="/tasks" className="btn">Manage Tasks</Link>
              <Link href="/approvals" className="btn">Approvals ({pendingApprovals})</Link>
              <button type="button" className="btn" onClick={runTick}>Run Schedule Tick</button>
            </div>
            {tickMsg && <div style={{ fontSize: 13, color: "var(--ok)" }}>{tickMsg}</div>}
          </div>

          <div className="card" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
            <div style={{ marginRight: "auto" }}>
              <strong>Owner Emergency Controls</strong>{" "}
              {org.global_stop ? (
                <span className="badge danger">EMERGENCY STOP ACTIVE</span>
              ) : org.autonomy_paused ? (
                <span className="badge warn">AUTONOMY PAUSED</span>
              ) : (
                <span className="badge ok">NORMAL OPERATIONS</span>
              )}
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => toggleFlag({ autonomy_paused: !org.autonomy_paused })}
            >
              {org.autonomy_paused ? "Resume Autonomous Ops" : "Pause Autonomous Ops"}
            </button>
            <button
              type="button"
              className={org.global_stop ? "btn primary" : "btn danger"}
              onClick={() => toggleFlag({ global_stop: !org.global_stop })}
            >
              {org.global_stop ? "Release Emergency Stop" : "Global Emergency Stop"}
            </button>
          </div>
        </div>
      )}
    </Shell>
  );
}
