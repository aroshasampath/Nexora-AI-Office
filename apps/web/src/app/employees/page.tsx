"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Employee {
  id: string;
  name: string;
  job_title: string;
  status: string;
  activation_state: string;
  token_budget: number;
}

const PRESETS = [
  { name: "Aria Vance", jobTitle: "AI CEO", responsibilities: "Strategic planning, Executive oversight, Department coordination", instructions: "You are the AI CEO of Nexora AI Office. Keep updates clear, practical, and natural." },
  { name: "Kael Silva", jobTitle: "AI COO", responsibilities: "Daily operations, Task delegation, Schedule monitoring", instructions: "You are the AI COO. Focus on execution, deadlines, and team coordination." },
  { name: "Nadia Perera", jobTitle: "Cybersecurity Lead (VAPT)", responsibilities: "VAPT scope review, Security audits, Finding QA", instructions: "You are the Cybersecurity Lead. Never run unauthorized scans; always verify scope and Owner approval." },
  { name: "Devon Jay", jobTitle: "Business Dev Analyst", responsibilities: "Opportunity discovery, Competitor research, Feasibility scoring", instructions: "You are a Business Development Analyst. Separate verified facts from estimates." },
];

export default function EmployeesPage() {
  const router = useRouter();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; name: string }>>([]);
  const [departmentId, setDepartmentId] = useState("");
  const [name, setName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [responsibilities, setResponsibilities] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [emps, depts] = await Promise.all([
        apiFetch<Employee[]>("/employees"),
        apiFetch<Array<{ id: string; name: string }>>("/departments"),
      ]);
      setEmployees(emps);
      setDepartments(depts);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { router.push("/login"); return; }
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const createEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/employees", {
        method: "POST",
        body: JSON.stringify({
          name,
          job_title: jobTitle,
          primary_department_id: departmentId || undefined,
          system_instructions: instructions,
          responsibilities: responsibilities.split(",").map((s) => s.trim()).filter(Boolean),
        }),
      });
      setName(""); setJobTitle(""); setDepartmentId(""); setInstructions(""); setResponsibilities("");
      setNotice("Draft employee created. Click Activate below to enable them.");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const activate = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/employees/${id}/activate`, { method: "POST" });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const togglePause = async (emp: Employee) => {
    setError(null);
    try {
      await apiFetch(`/employees/${emp.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: emp.status === "paused" ? "idle" : "paused" }),
      });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>AI Employees</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}
      {notice && <div className="card" style={{ borderColor: "var(--ok)", marginBottom: 16 }}>{notice}</div>}

      <form onSubmit={createEmployee} className="card" style={{ marginBottom: 20, display: "grid", gap: 10 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>Quick Fill:</span>
          {PRESETS.map((p) => (
            <button
              key={p.jobTitle}
              type="button"
              className="btn"
              style={{ fontSize: 12, padding: "4px 10px" }}
              onClick={() => {
                setName(p.name);
                setJobTitle(p.jobTitle);
                setResponsibilities(p.responsibilities);
                setInstructions(p.instructions);
              }}
            >
              {p.jobTitle}
            </button>
          ))}
        </div>
        <div className="grid">
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Name <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Aria Vance" />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Job Title <input required value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g. Chief Operating Officer" />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Department
            <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">Select department (optional)</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Responsibilities (comma-separated)
            <input value={responsibilities} onChange={(e) => setResponsibilities(e.target.value)} placeholder="Daily planning, Task delegation" />
          </label>
        </div>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          System Instructions
          <textarea rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Role instructions (required before activation)" />
        </label>
        <div>
          <button className="btn primary" type="submit">Create Draft Employee</button>
        </div>
      </form>

      {loading ? (
        <p style={{ color: "var(--muted)" }}>Loading employees...</p>
      ) : employees.length === 0 ? (
        <div className="card">No AI employees created yet.</div>
      ) : (
        <div className="card" style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr><th>Name</th><th>Title</th><th>State</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {employees.map((emp) => (
                <tr key={emp.id}>
                  <td><strong>{emp.name}</strong></td>
                  <td>{emp.job_title}</td>
                  <td><span className={`badge ${emp.activation_state === "active" ? "ok" : "warn"}`}>{emp.activation_state}</span></td>
                  <td><span className="badge">{emp.status}</span></td>
                  <td style={{ display: "flex", gap: 8 }}>
                    {emp.activation_state === "draft" && (
                      <button type="button" className="btn primary" onClick={() => activate(emp.id)}>Activate</button>
                    )}
                    {emp.activation_state === "active" && (
                      <button type="button" className="btn" onClick={() => togglePause(emp)}>
                        {emp.status === "paused" ? "Resume" : "Pause"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  );
}

