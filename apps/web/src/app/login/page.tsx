"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowser } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const sb = getSupabaseBrowser();
      const { error } =
        mode === "signin"
          ? await sb.auth.signInWithPassword({ email, password })
          : await sb.auth.signUp({ email, password });
      if (error) {
        setMessage(error.message);
      } else if (mode === "signup") {
        setMessage("Account created. Check your email if confirmation is enabled, or sign in.");
      } else {
        router.push("/");
      }
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20 }}>
      <form onSubmit={submit} className="card" style={{ width: "100%", maxWidth: 400, display: "grid", gap: 14 }}>
        <h1 style={{ margin: 0, fontSize: 20 }}>Nexora AI Office</h1>
        <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
          {mode === "signin" ? "Owner & Executive Sign In" : "Create Owner Account"}
        </p>
        <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
          Email
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
          Password
          <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {message && <div style={{ fontSize: 13, color: "var(--warn)" }}>{message}</div>}
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? "Please wait..." : mode === "signin" ? "Sign In" : "Sign Up"}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMessage(null); }}
        >
          {mode === "signin" ? "Need an account? Sign Up" : "Already have an account? Sign In"}
        </button>
      </form>
    </div>
  );
}

