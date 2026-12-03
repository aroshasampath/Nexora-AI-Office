"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Conversation { id: string; kind: string; title: string; message_count: number; max_messages: number }
interface Message { id: string; sender_type: string; message_type: string; content: string; created_at: string }
interface Employee { id: string; name: string; job_title: string; activation_state: string }

export default function ConversationsPage() {
  const router = useRouter();
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("department");
  const [draft, setDraft] = useState("");
  const [replyAgentId, setReplyAgentId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    try {
      const [c, e] = await Promise.all([
        apiFetch<Conversation[]>("/conversations"),
        apiFetch<Employee[]>("/employees"),
      ]);
      setConvs(c);
      setEmployees(e.filter((emp) => emp.activation_state === "active"));
      if (!selectedId && c[0]) setSelectedId(c[0].id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router, selectedId]);

  const loadMessages = useCallback(async (id: string) => {
    try {
      setMessages(await apiFetch<Message[]>(`/conversations/${id}/messages`));
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => { void loadList(); }, [loadList]);
  useEffect(() => { if (selectedId) void loadMessages(selectedId); }, [selectedId, loadMessages]);

  const createConv = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await apiFetch<{ id: string }>("/conversations", {
        method: "POST",
        body: JSON.stringify({ title, kind }),
      });
      setTitle("");
      setSelectedId(created.id);
      await loadList();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !draft.trim()) return;
    setError(null);
    try {
      await apiFetch(`/conversations/${selectedId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: draft }),
      });
      const promptText = draft;
      setDraft("");
      if (replyAgentId) {
        await apiFetch(`/employees/${replyAgentId}/run`, {
          method: "POST",
          body: JSON.stringify({ prompt: promptText, conversation_id: selectedId }),
        });
      }
      await loadMessages(selectedId);
      await loadList();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Shell>
      <h1 style={{ marginTop: 0 }}>Agent Conversations</h1>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}

      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "280px 1fr" }}>
        <div style={{ display: "grid", gap: 12, alignContent: "start" }}>
          <form onSubmit={createConv} className="card" style={{ display: "grid", gap: 8 }}>
            <strong style={{ fontSize: 14 }}>New Conversation</strong>
            <input required placeholder="Topic title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="direct">Direct</option>
              <option value="department">Department</option>
              <option value="cross_department">Cross-Department</option>
              <option value="project">Project</option>
              <option value="meeting">Meeting</option>
            </select>
            <button className="btn primary" type="submit">Create</button>
          </form>

          <div className="card" style={{ display: "grid", gap: 6 }}>
            {convs.length === 0 ? (
              <span style={{ color: "var(--muted)", fontSize: 13 }}>No conversations yet.</span>
            ) : (
              convs.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`btn ${selectedId === c.id ? "primary" : ""}`}
                  style={{ textAlign: "left" }}
                  onClick={() => setSelectedId(c.id)}
                >
                  <div>{c.title}</div>
                  <div style={{ fontSize: 11, opacity: 0.8 }}>{c.kind} · {c.message_count}/{c.max_messages}</div>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="card" style={{ display: "grid", gap: 12, alignContent: "space-between", minHeight: 420 }}>
          <div style={{ display: "grid", gap: 10, maxHeight: 380, overflowY: "auto" }}>
            {messages.length === 0 ? (
              <p style={{ color: "var(--muted)", margin: 0 }}>Select or start a conversation to see persistent messages.</p>
            ) : (
              messages.map((m) => (
                <div key={m.id} style={{ padding: 10, borderRadius: 8, background: "var(--surface-2)" }}>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>
                    <strong>{m.sender_type.toUpperCase()}</strong> · {m.message_type} · {new Date(m.created_at).toLocaleTimeString()}
                  </div>
                  <div style={{ fontSize: 14, whiteSpace: "pre-wrap" }}>{m.content}</div>
                </div>
              ))
            )}
          </div>

          {selectedId && (
            <form onSubmit={sendMessage} style={{ display: "grid", gap: 8 }}>
              <div style={{ display: "flex", gap: 8 }}>
                <select value={replyAgentId} onChange={(e) => setReplyAgentId(e.target.value)} style={{ maxWidth: 240 }}>
                  <option value="">Owner message only</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>Ask {emp.name} ({emp.job_title}) to reply</option>
                  ))}
                </select>
                <input required placeholder="Write a message..." value={draft} onChange={(e) => setDraft(e.target.value)} />
                <button className="btn primary" type="submit">Send</button>
              </div>
            </form>
          )}
        </div>
      </div>
    </Shell>
  );
}

