"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Org { name: string; timezone: string }
interface ByokStatus { configured: boolean; last4: string | null; default_model: string }

export default function SettingsPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [byok, setByok] = useState<ByokStatus | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("gemini-3.5-flash-lite");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [o, b] = await Promise.all([
        apiFetch<Org>("/office"),
        apiFetch<ByokStatus>("/office/byok").catch(() => null),
      ]);
      setName(o.name);
      setTimezone(o.timezone);
      if (b) {
        setByok(b);
        setModel(b.default_model);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const saveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/office/settings", { method: "PATCH", body: JSON.stringify({ name, timezone }) });
      setNotice("Organization settings saved.");
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const saveByok = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<ByokStatus>("/office/byok", {
        method: "PUT",
        body: JSON.stringify({ gemini_api_key: apiKey, default_model: model }),
      });
      setByok(res);
      setApiKey("");
      setNotice("Your organization Gemini API key has been encrypted and saved.");
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const removeByok = async () => {
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/office/byok", { method: "DELETE" });
      setByok({ configured: false, last4: null, default_model: model });
      setNotice("Organization BYOK key removed.");
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Office Settings</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}
      {notice && <div className="card" style={{ borderColor: "var(--ok)", marginBottom: 16 }}>{notice}</div>}

      <div className="grid">
        <form onSubmit={saveOrg} className="card" style={{ display: "grid", gap: 12, alignContent: "start" }}>
          <strong style={{ fontSize: 15 }}>Organization Details</strong>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Organization Name <input required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Office Timezone (IANA) <input required value={timezone} onChange={(e) => setTimezone(e.target.value)} />
          </label>
          <div><button className="btn primary" type="submit">Save Organization</button></div>
        </form>

        <form onSubmit={saveByok} className="card" style={{ display: "grid", gap: 12, alignContent: "start" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: 15 }}>Gemini API Key (BYOK)</strong>
            <span className={`badge ${byok?.configured ? "ok" : "warn"}`}>
              {byok?.configured ? `Active (••••${byok.last4})` : "Using Platform Default"}
            </span>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>
            Each organization can use its own Google Gemini API key so your AI employees never share tokens with other tenants.
          </p>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Gemini API Key
            <input type="password" required minLength={10} placeholder="Paste your Gemini API key..." value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Default Model
            <input required value={model} onChange={(e) => setModel(e.target.value)} />
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn primary" type="submit">Save My Key</button>
            {byok?.configured && (
              <button type="button" className="btn danger" onClick={removeByok}>Remove Key</button>
            )}
          </div>
        </form>
      </div>
    </Shell>
  );
}
