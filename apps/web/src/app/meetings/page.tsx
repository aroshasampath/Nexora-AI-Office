"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Meeting { id: string; title: string; kind: string; status: string; summary: string | null }

export default function MeetingsPage() {
  const router = useRouter();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("department");
  const [summaryMap, setSummaryMap] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setMeetings(await apiFetch<Meeting[]>("/meetings"));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const createMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/meetings", { method: "POST", body: JSON.stringify({ title, kind }) });
      setTitle("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const startMeeting = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/meetings/${id}/start`, { method: "POST" });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const completeMeeting = async (id: string) => {
    setError(null);
    try {
      const summary = summaryMap[id] || "Meeting completed.";
      await apiFetch(`/meetings/${id}/complete`, { method: "POST", body: JSON.stringify({ summary, action_items: [] }) });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Meetings</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}

      <form onSubmit={createMeeting} className="card" style={{ marginBottom: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input required placeholder="Meeting title" value={title} onChange={(e) => setTitle(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
        <select value={kind} onChange={(e) => setKind(e.target.value)} style={{ maxWidth: 180 }}>
          <option value="department">Department</option>
          <option value="cross_department">Cross-Department</option>
          <option value="executive">Executive</option>
          <option value="client">Client</option>
        </select>
        <button className="btn primary" type="submit">Schedule Meeting</button>
      </form>

      <div style={{ display: "grid", gap: 10 }}>
        {meetings.length === 0 ? <div className="card">No meetings scheduled.</div> : meetings.map((m) => (
          <div key={m.id} className="card" style={{ display: "grid", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div><strong>{m.title}</strong> <span className="badge">{m.kind}</span></div>
              <span className={`badge ${m.status === "completed" ? "ok" : "warn"}`}>{m.status}</span>
            </div>
            {m.summary && <div style={{ fontSize: 13, color: "var(--muted)" }}>{m.summary}</div>}
            <div style={{ display: "flex", gap: 8 }}>
              {m.status === "scheduled" && <button type="button" className="btn" onClick={() => startMeeting(m.id)}>Start</button>}
              {m.status === "in_progress" && (
                <>
                  <input placeholder="Meeting summary..." value={summaryMap[m.id] ?? ""} onChange={(e) => setSummaryMap({ ...summaryMap, [m.id]: e.target.value })} />
                  <button type="button" className="btn primary" onClick={() => completeMeeting(m.id)}>Complete</button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

