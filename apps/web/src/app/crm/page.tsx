"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Lead {
  id: string;
  company_name: string;
  contact_name: string | null;
  contact_email: string | null;
  score: number;
  stage: string;
}

export default function CrmPage() {
  const router = useRouter();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [company, setCompany] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [score, setScore] = useState(60);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setLeads(await apiFetch<Lead[]>("/leads"));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const addLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/leads", {
        method: "POST",
        body: JSON.stringify({
          company_name: company,
          contact_name: contactName || undefined,
          contact_email: contactEmail || undefined,
          score: Number(score),
        }),
      });
      setCompany(""); setContactName(""); setContactEmail("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const act = async (path: string) => {
    setError(null);
    try {
      await apiFetch(path, { method: "POST" });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>CRM &amp; Lead Pipeline</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}

      <form onSubmit={addLead} className="card" style={{ marginBottom: 20, display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", alignItems: "end" }}>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Company <input required value={company} onChange={(e) => setCompany(e.target.value)} />
        </label>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Contact Name <input value={contactName} onChange={(e) => setContactName(e.target.value)} />
        </label>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Verified Email <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
        </label>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Score <input type="number" min={0} max={100} value={score} onChange={(e) => setScore(Number(e.target.value))} />
        </label>
        <button className="btn primary" type="submit">Add Lead</button>
      </form>

      <div className="card" style={{ overflowX: "auto" }}>
        {leads.length === 0 ? <p style={{ color: "var(--muted)", margin: 0 }}>No leads in pipeline.</p> : (
          <table>
            <thead>
              <tr><th>Company</th><th>Contact</th><th>Score</th><th>Stage</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id}>
                  <td><strong>{l.company_name}</strong></td>
                  <td>{l.contact_name ?? "-"} {l.contact_email ? `(${l.contact_email})` : ""}</td>
                  <td>{l.score}</td>
                  <td><span className="badge">{l.stage}</span></td>
                  <td style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {(l.stage === "discovered" || l.stage === "qualified") && (
                      <button type="button" className="btn" onClick={() => act(`/leads/${l.id}/request-outreach`)}>Request Outreach Approval</button>
                    )}
                    {l.stage === "outreach_pending" && (
                      <button type="button" className="btn primary" onClick={() => act(`/leads/${l.id}/send-outreach`)}>Send Approved Outreach</button>
                    )}
                    {l.stage !== "won" && (
                      <button type="button" className="btn" onClick={() => act(`/leads/${l.id}/convert`)}>Convert to Client</button>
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

