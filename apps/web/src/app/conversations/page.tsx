"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { apiFetch, ApiError } from "@/lib/api";

interface Conversation { id: string; kind: string; title: string; message_count: number; max_messages: number }
interface Message { id: string; sender_type: string; sender_agent_id?: string | null; message_type: string; content: string; created_at: string }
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
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadList = useCallback(async () => {
    try {
      const [c, e] = await Promise.all([
        apiFetch<Conversation[]>("/conversations"),
        apiFetch<Employee[]>("/employees"),
      ]);
      setConvs(c);
      const active = e.filter((emp) => emp.activation_state === "active");
      setEmployees(active);
      if (!selectedId && c[0]) setSelectedId(c[0].id);
      if (!replyAgentId && active[0]) setReplyAgentId(active[0].id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push("/login"); return; }
      setError((err as Error).message);
    }
  }, [router, selectedId, replyAgentId]);

  const loadMessages = useCallback(async (id: string) => {
    try {
      setMessages(await apiFetch<Message[]>(`/conversations/${id}/messages`));
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => { void loadList(); }, [loadList]);
  useEffect(() => { if (selectedId) void loadMessages(selectedId); }, [selectedId, loadMessages]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, sending]);

  const agentName = (id?: string | null) => employees.find((e) => e.id === id)?.name ?? "AI Employee";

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
    if (!selectedId || !draft.trim() || sending) return;
    setError(null);
    setSending(true);
    try {
      const promptText = draft;
      setDraft("");
      await apiFetch(`/conversations/${selectedId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: promptText }),
      });
      await loadMessages(selectedId);
      if (replyAgentId) {
        const turn = await apiFetch<{ executed: boolean; reason?: string; finalText: string }>(
          `/employees/${replyAgentId}/run`,
          {
            method: "POST",
            body: JSON.stringify({ prompt: promptText, conversation_id: selectedId }),
          },
        );
        if (!turn.executed) {
          setError(`Agent did not reply (${turn.reason ?? "not_executed"}). Check agent status, schedule, or Emergency Controls.`);
        }
        await loadMessages(selectedId);
      }
      await loadList();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <Shell>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <h1 style={{ margin: 0 }}>Agent Conversations</h1>
          <div style={{ color: "var(--muted)", fontSize: 13 }}>Chat in English, සිංහල, or Singlish — all messages are saved persistently.</div>
        </div>
      </div>
      {error && <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>{error}</div>}

      <div className="chat-grid">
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
            <strong style={{ fontSize: 13, color: "var(--muted)" }}>CHANNELS</strong>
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
                  <div style={{ fontWeight: 600 }}>{c.title}</div>
                  <div style={{ fontSize: 11, opacity: 0.8 }}>{c.kind} · {c.message_count}/{c.max_messages}</div>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="card" style={{ display: "grid", gap: 12, alignContent: "space-between", minHeight: 500 }}>
          <div className="chat-messages">
            {messages.length === 0 ? (
              <p style={{ color: "var(--muted)", margin: "auto" }}>Select or start a conversation to chat with your AI team.</p>
            ) : (
              messages.map((m) => {
                const isHuman = m.sender_type === "human";
                return (
                  <div key={m.id} className={`msg-bubble ${isHuman ? "human" : "agent"}`}>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>
                      <strong>{isHuman ? "You (Owner)" : agentName(m.sender_agent_id)}</strong> · {new Date(m.created_at).toLocaleTimeString()}
                    </div>
                    <div style={{ fontSize: 14, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{m.content}</div>
                  </div>
                );
              })
            )}
            {sending && (
              <div className="msg-bubble agent" style={{ color: "var(--muted)", fontSize: 13 }}>
                Thinking &amp; replying...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {selectedId && (
            <form onSubmit={sendMessage} style={{ display: "grid", gap: 8, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <select value={replyAgentId} onChange={(e) => setReplyAgentId(e.target.value)} style={{ maxWidth: 240 }} disabled={sending}>
                  <option value="">Owner message only</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>Reply: {emp.name} ({emp.job_title})</option>
                  ))}
                </select>
                <input
                  required
                  disabled={sending}
                  placeholder="Type in English, සිංහල, or Singlish..."
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  style={{ flex: 1, minWidth: 200 }}
                />
                <button className="btn primary" type="submit" disabled={sending}>
                  {sending ? "Sending..." : "Send"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </Shell>
  );
}
