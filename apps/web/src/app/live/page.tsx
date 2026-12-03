"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Employee { id: string; name: string; job_title: string; status: string; activation_state: string }
interface Activity { id: string; actor_type: string; event: string; created_at: string }
interface Notification { id: string; kind: string; title: string; body: string; read_at: string | null; created_at: string }

export default function LiveOfficePage() {
  const router = useRouter();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [tickInfo, setTickInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [e, a, n] = await Promise.all([
        apiFetch<Employee[]>("/employees"),
        apiFetch<Activity[]>("/activity-logs"),
        apiFetch<Notification[]>("/notifications"),
      ]);
      setEmployees(e);
      setActivity(a);
      setNotifs(n);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const runTick = async () => {
    setError(null);
    try {
      const res = await apiFetch<Record<string, unknown>>("/cron/tick", { method: "POST" });
      setTickInfo(JSON.stringify(res));
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>Live Office</h1>
        <button type="button" className="btn primary" onClick={runTick}>Run Schedule Tick</button>
      </div>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}
      {tickInfo && <div className="card" style={{ marginBottom: 16, fontSize: 13 }}>Tick result: <code>{tickInfo}</code></div>}

      <div className="grid" style={{ marginBottom: 20 }}>
        {employees.length === 0 ? (
          <div className="card">No AI employees yet.</div>
        ) : (
          employees.map((e) => (
            <div key={e.id} className="card">
              <strong>{e.name}</strong>
              <div style={{ color: "var(--muted)", fontSize: 13 }}>{e.job_title}</div>
              <div style={{ marginTop: 8, display: "flex", gap: 6 }}>
                <span className={`badge ${e.status === "working" ? "ok" : "warn"}`}>{e.status}</span>
                <span className="badge">{e.activation_state}</span>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="grid">
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Notifications</h2>
          {notifs.length === 0 ? <p style={{ color: "var(--muted)" }}>No notifications.</p> : (
            <div style={{ display: "grid", gap: 8 }}>
              {notifs.map((n) => (
                <div key={n.id} style={{ padding: 8, borderRadius: 8, background: "var(--surface-2)", fontSize: 13 }}>
                  <strong>{n.title}</strong>
                  {n.body && <div style={{ color: "var(--muted)", marginTop: 2 }}>{n.body}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Real Activity Feed</h2>
          {activity.length === 0 ? <p style={{ color: "var(--muted)" }}>No activity recorded yet.</p> : (
            <div style={{ display: "grid", gap: 8 }}>
              {activity.slice(0, 15).map((a) => (
                <div key={a.id} style={{ fontSize: 13, borderBottom: "1px solid var(--border)", paddingBottom: 6 }}>
                  <code>{a.event}</code> <span style={{ color: "var(--muted)" }}>({a.actor_type}) · {new Date(a.created_at).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Shell>
  );
}

