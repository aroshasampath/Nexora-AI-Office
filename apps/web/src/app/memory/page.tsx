"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface MemoryItem { id: string; layer: string; title: string; content: string; visibility: string; created_at: string }

export default function MemoryPage() {
  const router = useRouter();
  const [items, setItems] = useState<MemoryItem[]>([]);
  const [query, setQuery] = useState("");
  const [filterLayer, setFilterLayer] = useState("");
  const [layer, setLayer] = useState("organization");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filterLayer) params.set("layer", filterLayer);
      if (query.trim()) params.set("q", query.trim());
      setItems(await apiFetch<MemoryItem[]>(`/memory?${params.toString()}`));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router, filterLayer, query]);

  useEffect(() => { void load(); }, [load]);

  const addMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/memory", {
        method: "POST",
        body: JSON.stringify({ layer, title, content, visibility: layer === "employee" ? "private" : layer }),
      });
      setTitle(""); setContent("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Memory Center (4-Layer)</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}

      <form onSubmit={addMemory} className="card" style={{ marginBottom: 16, display: "grid", gap: 10 }}>
        <div className="grid">
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Layer
            <select value={layer} onChange={(e) => setLayer(e.target.value)}>
              <option value="organization">Organization</option>
              <option value="department">Department</option>
              <option value="project">Project</option>
              <option value="employee">Employee</option>
            </select>
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Title <input required value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
        </div>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Content <textarea rows={2} required value={content} onChange={(e) => setContent(e.target.value)} />
        </label>
        <div><button className="btn primary" type="submit">Store Memory</button></div>
      </form>

      <div className="card" style={{ marginBottom: 16, display: "flex", gap: 8 }}>
        <input placeholder="Search memories..." value={query} onChange={(e) => setQuery(e.target.value)} />
        <select value={filterLayer} onChange={(e) => setFilterLayer(e.target.value)} style={{ maxWidth: 180 }}>
          <option value="">All Layers</option>
          <option value="organization">Organization</option>
          <option value="department">Department</option>
          <option value="project">Project</option>
          <option value="employee">Employee</option>
        </select>
      </div>

      <div style={{ display: "grid", gap: 10 }}>
        {items.length === 0 ? (
          <div className="card">No memory entries found.</div>
        ) : (
          items.map((m) => (
            <div key={m.id} className="card">
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
                <span className="badge">{m.layer}</span>
                <strong>{m.title}</strong>
              </div>
              <div style={{ fontSize: 14, color: "var(--muted)" }}>{m.content}</div>
            </div>
          ))
        )}
      </div>
    </Shell>
  );
}

