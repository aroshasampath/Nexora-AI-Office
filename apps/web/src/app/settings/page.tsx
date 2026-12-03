"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Org { name: string; timezone: string }

export default function SettingsPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const o = await apiFetch<Org>("/office");
      setName(o.name);
      setTimezone(o.timezone);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    try {
      await apiFetch("/office/settings", { method: "PATCH", body: JSON.stringify({ name, timezone }) });
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Office Settings</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}
      <form onSubmit={save} className="card" style={{ maxWidth: 460, display: "grid", gap: 12 }}>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Organization Name <input required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Office Timezone (IANA) <input required value={timezone} onChange={(e) => setTimezone(e.target.value)} />
        </label>
        {saved && <div style={{ color: "var(--ok)", fontSize: 13 }}>Settings saved.</div>}
        <div><button className="btn primary" type="submit">Save Settings</button></div>
      </form>
    </Shell>
  );
}

