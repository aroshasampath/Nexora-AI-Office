"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Department { id: string; name: string; slug: string; description: string | null; status: string }
interface BusinessUnit { id: string; department_id: string; name: string; slug: string; status: string }

export default function DepartmentsPage() {
  const router = useRouter();
  const [depts, setDepts] = useState<Department[]>([]);
  const [units, setUnits] = useState<BusinessUnit[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [slugTouched, setSlugTouched] = useState(false);

  const toSlug = (v: string) =>
    v.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [d, u] = await Promise.all([
        apiFetch<Department[]>("/departments"),
        apiFetch<BusinessUnit[]>("/business-units"),
      ]);
      setDepts(d);
      setUnits(u);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { router.push("/login"); return; }
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const createDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/departments", {
        method: "POST",
        body: JSON.stringify({ name, slug, description: description || undefined }),
      });
      setName(""); setSlug(""); setDescription("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const toggleStatus = async (d: Department) => {
    setError(null);
    try {
      await apiFetch(`/departments/${d.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: d.status === "active" ? "paused" : "active" }),
      });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Departments &amp; Business Units</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}

      <form onSubmit={createDept} className="card" style={{ marginBottom: 20, display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", alignItems: "end" }}>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Name <input required value={name} onChange={(e) => { setName(e.target.value); if (!slugTouched) setSlug(toSlug(e.target.value)); }} placeholder="e.g. Data Science" />
        </label>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Slug <input required pattern="[a-z0-9-]{2,40}" value={slug} onChange={(e) => { setSlugTouched(true); setSlug(e.target.value); }} placeholder="data-science" />
        </label>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Description <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" />
        </label>
        <button className="btn primary" type="submit">Add Department</button>
      </form>

      {loading ? (
        <p style={{ color: "var(--muted)" }}>Loading departments...</p>
      ) : depts.length === 0 ? (
        <div className="card">No departments found. Initialize your organization from Overview first.</div>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {depts.map((d) => {
            const deptUnits = units.filter((u) => u.department_id === d.id);
            return (
              <div key={d.id} className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  <div>
                    <strong>{d.name}</strong> <span style={{ color: "var(--muted)", fontSize: 12 }}>({d.slug})</span>
                    {d.description && <div style={{ color: "var(--muted)", fontSize: 13, marginTop: 4 }}>{d.description}</div>}
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <span className={`badge ${d.status === "active" ? "ok" : "warn"}`}>{d.status}</span>
                    <button type="button" className="btn" onClick={() => toggleStatus(d)}>
                      {d.status === "active" ? "Pause" : "Resume"}
                    </button>
                  </div>
                </div>
                {deptUnits.length > 0 && (
                  <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {deptUnits.map((u) => (
                      <span key={u.id} className="badge">{u.name}</span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Shell>
  );
}

