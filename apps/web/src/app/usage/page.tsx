"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface UsageEntry {
  id: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  duration_ms: number;
  status: string;
  created_at: string;
}

export default function UsagePage() {
  const router = useRouter();
  const [rows, setRows] = useState<UsageEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRows(await apiFetch<UsageEntry[]>("/ai-usage"));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>AI Usage Monitor</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}
      <div className="card" style={{ overflowX: "auto" }}>
        {rows.length === 0 ? (
          <p style={{ color: "var(--muted)", margin: 0 }}>No Gemini API calls recorded yet.</p>
        ) : (
          <table>
            <thead>
              <tr><th>Time</th><th>Model</th><th>Input</th><th>Output</th><th>Duration</th><th>Status</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.created_at).toLocaleString()}</td>
                  <td><code>{r.model}</code></td>
                  <td>{r.input_tokens}</td>
                  <td>{r.output_tokens}</td>
                  <td>{r.duration_ms} ms</td>
                  <td><span className={`badge ${r.status === "ok" ? "ok" : "danger"}`}>{r.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Shell>
  );
}

