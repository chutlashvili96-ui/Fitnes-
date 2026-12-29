"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Dumbbell, LoaderCircle, MessageCircle, Plus, Send, ShieldCheck, Sparkles } from "lucide-react";

type Conversation = { id: string; title: string; created_at: string; updated_at: string };
type SuggestedWorkout = { title: string; exercises: { exercise_id: string; exercise_name: string; target_sets: number; target_reps: string; rest_seconds: number; technique: string }[] };
type Message = { id: string; role: "user" | "assistant"; content: string; context_labels: string[]; created_at: string; suggested_workout?: SuggestedWorkout | null };

export function CoachSection({ t }: { t: (key: string) => string }) {
  const [conversations, setConversations] = useState<Conversation[]>([]); const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]); const [text, setText] = useState("");
  const [consented, setConsented] = useState(false); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [applying, setApplying] = useState<string | null>(null); const [savedSuggestion, setSavedSuggestion] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const loadConversations = useCallback(async () => {
    const response = await fetch("/api/ai/coach"); const data = await response.json();
    if (!response.ok) throw new Error(); setConversations(data.conversations); setConsented(data.consented);
    return data as { conversations: Conversation[]; consented: boolean };
  }, []);
  const openConversation = useCallback(async (id: string | null) => {
    setSelected(id); setMessages([]); setError("");
    if (!id) return;
    try { const response = await fetch(`/api/ai/coach?conversation_id=${encodeURIComponent(id)}`); const data = await response.json(); if (!response.ok) throw new Error(); setMessages(data.messages); }
    catch { setError(t("coach.loadError")); }
  }, [t]);
  useEffect(() => {
    let active = true;
    void loadConversations().then((data) => {
      if (!active) return;
      if (data.conversations.length) void openConversation(data.conversations[0].id);
    }).catch(() => { if (active) setError(t("coach.loadError")); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadConversations, openConversation, t]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const message = text.trim(); if (!message || busy) return;
    setBusy(true); setError("");
    const optimistic: Message = { id: `pending-${Date.now()}`, role: "user", content: message, context_labels: [], created_at: new Date().toISOString() };
    setMessages((current) => [...current, optimistic]); setText("");
    try {
      const response = await fetch("/api/ai/coach", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message, conversation_id: selected }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.code === "ai_consent_required" ? t("coach.consentRequired") : data.error || t("coach.sendError"));
      setSelected(data.conversation_id);
      setMessages((current) => [...current.filter((item) => item.id !== optimistic.id), optimistic, { ...data.message, suggested_workout: data.suggested_workout }]);
      await loadConversations();
      if (data.needs_professional_assessment) setError(t("coach.professionalAssessment"));
    } catch (cause) {
      setMessages((current) => current.filter((item) => item.id !== optimistic.id)); setText(message);
      setError(cause instanceof Error ? cause.message : t("coach.sendError"));
    } finally { setBusy(false); }
  }

  async function saveSuggestedWorkout(message: Message) {
    const suggestion = message.suggested_workout;
    if (!suggestion || applying) return;
    setApplying(message.id); setError("");
    try {
      const response = await fetch("/api/workouts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: suggestion.title, scheduled_for: null, exercises: suggestion.exercises.map((exercise) => ({ ...exercise, exercise_name: exercise.exercise_name || exercise.exercise_id })) }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || t("coach.applyError"));
      setSavedSuggestion(message.id); window.dispatchEvent(new Event("formai:data-change"));
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("coach.applyError")); }
    finally { setApplying(null); }
  }

  return <div className="coach-layout"><aside className="conversation-panel"><button className="secondary-button new-chat" onClick={() => { setSelected(null); setMessages([]); setError(""); }}><Plus size={15}/>{t("coach.newConversation")}</button><div className="conversation-list">{conversations.map((conversation) => <button key={conversation.id} className={`conversation-item ${selected === conversation.id ? "active" : ""}`} onClick={() => void openConversation(conversation.id)}><MessageCircle size={14}/><span>{conversation.title}</span></button>)}</div></aside>
    <section className="coach-chat"><header className="coach-chat-head"><div className="coach-avatar"><Sparkles size={17}/></div><div><strong>{t("coach.chatTitle")}</strong><span>{t("coach.chatSubtitle")}</span></div><span className="coach-private"><ShieldCheck size={14}/>{t("coach.private")}</span></header>
      {!consented && !loading && <div className="consent-warning">{t("coach.consentRequired")} <a href="/onboarding">{t("coach.openProfile")}</a></div>}
      <div className="chat-messages" role="log" aria-live="polite" aria-busy={busy || loading}>{loading ? <div className="record-empty"><LoaderCircle className="spin" size={19}/>{t("common.loading")}</div> : messages.length === 0 ? <div className="chat-empty"><span><Sparkles size={20}/></span><strong>{t("coach.emptyTitle")}</strong><p>{t("coach.emptyBody")}</p></div> : messages.map((message) => <article className={`chat-message ${message.role}`} key={message.id}><div className="chat-role">{message.role === "assistant" ? t("coach.chatTitle") : t("coach.you")}</div><p>{message.content}</p>{message.context_labels?.length > 0 && <div className="context-tags">{message.context_labels.map((label) => <span key={label}>{label}</span>)}</div>}{message.role === "assistant" && message.suggested_workout && <div className="coach-workout-suggestion"><div className="coach-suggestion-title"><Dumbbell size={15}/><strong>{message.suggested_workout.title}</strong></div><div className="coach-suggestion-exercises">{message.suggested_workout.exercises.map((exercise) => <span key={exercise.exercise_id}>{exercise.exercise_name} <small>{exercise.target_sets} × {exercise.target_reps}</small></span>)}</div><button className="secondary-button" disabled={applying === message.id || savedSuggestion === message.id} onClick={() => void saveSuggestedWorkout(message)}>{savedSuggestion === message.id ? <CheckCircle2 size={14}/> : applying === message.id ? <LoaderCircle className="spin" size={14}/> : <Plus size={14}/>} {savedSuggestion === message.id ? t("coach.appliedWorkout") : t("coach.applyWorkout")}</button></div>}</article>)}{busy && <div className="chat-thinking"><LoaderCircle className="spin" size={15}/>{t("coach.thinking")}</div>}<div ref={bottom}/></div>
      {error && <div className="chat-error" role="alert">{error}</div>}
      <form className="chat-compose" onSubmit={send}><textarea rows={2} value={text} onChange={(event) => setText(event.target.value)} maxLength={3000} placeholder={t("coach.messageHint")} disabled={busy || loading || !consented}/><button disabled={busy || loading || !consented || !text.trim()} aria-label={t("coach.send")}><Send size={17}/></button><small>{t("coach.disclaimer")}</small></form>
    </section></div>;
}
