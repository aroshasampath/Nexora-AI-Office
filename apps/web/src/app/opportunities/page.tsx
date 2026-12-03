"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Opportunity {
  id: string;
  title: string;
  category: string;
  market: string;
  feasibility_score: number;
  confidence_level: string;
  review_status: string;
  source_urls: string[];
  verified_facts: string[];
  ai_estimates: string[];
}

export default function OpportunitiesPage() {
  const router = useRouter();
  const [items, setItems] = useState<Opportunity[]>([]);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("SaaS");
  const [market, setMarket] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [verifiedFact, setVerifiedFact] = useState("");
  const [aiEstimate, setAiEstimate] = useState("");
  const [score, setScore] = useState(65);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await apiFetch<Opportunity[]>("/opportunities"));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const createOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/opportunities", {
        method: "POST",
        body: JSON.stringify({
          title,
          category,
          market,
          source_urls: sourceUrl.trim() ? [sourceUrl.trim()] : [],
          verified_facts: verifiedFact.trim() ? [verifiedFact.trim()] : [],
          ai_estimates: aiEstimate.trim() ? [aiEstimate.trim()] : [],
          feasibility_score: Number(score),
        }),
      });
      setTitle(""); setMarket(""); setSourceUrl(""); setVerifiedFact(""); setAiEstimate("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const submitForApproval = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/opportunities/${id}/submit`, { method: "POST" });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Business Opportunities</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}

      <form onSubmit={createOpp} className="card" style={{ marginBottom: 20, display: "grid", gap: 10 }}>
        <div className="grid">
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Title <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Automated ISO 27001 Readiness" />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Category <input required value={category} onChange={(e) => setCategory(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Target Market <input required value={market} onChange={(e) => setMarket(e.target.value)} placeholder="e.g. Mid-market FinTech" />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Feasibility Score (0-100) <input type="number" min={0} max={100} value={score} onChange={(e) => setScore(Number(e.target.value))} />
          </label>
        </div>
        <div className="grid">
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Evidence Source URL <input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://..." />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Verified Fact <input value={verifiedFact} onChange={(e) => setVerifiedFact(e.target.value)} placeholder="Observed market data..." />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            AI Estimate (clearly separated) <input value={aiEstimate} onChange={(e) => setAiEstimate(e.target.value)} placeholder="Estimated TAM / pricing..." />
          </label>
        </div>
        <div><button className="btn primary" type="submit">Save Opportunity</button></div>
      </form>

      <div style={{ display: "grid", gap: 12 }}>
        {items.length === 0 ? <div className="card">No opportunities discovered yet.</div> : items.map((o) => (
          <div key={o.id} className="card" style={{ display: "grid", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong>{o.title}</strong> <span className="badge">{o.category}</span> <span className="badge">{o.market}</span>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span className="badge">Score: {o.feasibility_score}/100</span>
                <span className={`badge ${o.review_status === "approved" ? "ok" : "warn"}`}>{o.review_status}</span>
                {o.review_status === "draft" && (
                  <button type="button" className="btn primary" onClick={() => submitForApproval(o.id)}>Submit to Owner</button>
                )}
              </div>
            </div>
            <div style={{ fontSize: 13, color: "var(--muted)" }}>
              <strong>Verified facts:</strong> {o.verified_facts.join("; ") || "None"} · <strong>Sources:</strong> {o.source_urls.length}
            </div>
            <div style={{ fontSize: 13, color: "var(--muted)" }}>
              <strong>AI estimates:</strong> {o.ai_estimates.join("; ") || "None"}
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

