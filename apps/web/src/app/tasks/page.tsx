"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Task {
  id: string;
  title: string;
  status: string;
  priority_score: number;
  delegation_depth: number;
  assigned_agent_id: string | null;
}
interface Employee { id: string; name: string; job_title: string }

export default function TasksPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [priority, setPriority] = useState(50);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [t, e] = await Promise.all([apiFetch<Task[]>("/tasks"), apiFetch<Employee[]>("/employees")]);
      setTasks(t);
      setEmployees(e);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const createTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/tasks", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          assigned_agent_id: assigneeId || undefined,
          priority_score: Number(priority),
        }),
      });
      setTitle(""); setDescription(""); setAssigneeId("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    setError(null);
    try {
      await apiFetch(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Task Center</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}

      <form onSubmit={createTask} className="card" style={{ marginBottom: 20, display: "grid", gap: 10 }}>
        <div className="grid">
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Task Title <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Research SaaS competitors" />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Assign To
            <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">Unassigned (Backlog)</option>
              {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name} — {emp.job_title}</option>)}
            </select>
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Priority (0-100) <input type="number" min={0} max={100} value={priority} onChange={(e) => setPriority(Number(e.target.value))} />
          </label>
        </div>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Description <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div><button className="btn primary" type="submit">Create Task</button></div>
      </form>

      <div className="card" style={{ overflowX: "auto" }}>
        {tasks.length === 0 ? (
          <p style={{ color: "var(--muted)", margin: 0 }}>No tasks created yet.</p>
        ) : (
          <table>
            <thead>
              <tr><th>Title</th><th>Status</th><th>Priority</th><th>Depth</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td><strong>{t.title}</strong></td>
                  <td><span className="badge">{t.status}</span></td>
                  <td>{t.priority_score}</td>
                  <td>{t.delegation_depth}</td>
                  <td style={{ display: "flex", gap: 6 }}>
                    {t.status !== "completed" && t.status !== "cancelled" && (
                      <>
                        <button type="button" className="btn" onClick={() => updateStatus(t.id, "completed")}>Complete</button>
                        <button type="button" className="btn danger" onClick={() => updateStatus(t.id, "cancelled")}>Cancel</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Shell>
  );
}

