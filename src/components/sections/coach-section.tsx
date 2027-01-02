"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Archive, ArchiveRestore, CheckCircle2, Dumbbell, History, LoaderCircle, MessageCircle, MoonStar, Plus, Send, Sparkles, Utensils, Weight } from "lucide-react";
import { SchedulePlanner, type PlanRequest } from "@/components/muscle/schedule-planner";
import { useLanguage } from "@/components/language-provider";
import { localDayBounds } from "@/lib/local-date";

type Conversation = { id: string; title: string; created_at: string; updated_at: string; closed_at?: string | null };
type SuggestedWorkout = { title: string; exercises: { exercise_id: string; exercise_name: string; target_sets: number; target_reps: string; rest_seconds: number; technique: string }[] };
type Message = { id: string; role: "user" | "assistant"; content: string; context_labels: string[]; created_at: string; suggested_workout?: SuggestedWorkout | null; plan_request?: PlanRequest | null };

export function CoachSection({ t }: { t: (key: string) => string }) {
  const { language } = useLanguage();
  const locale = language === "ka" ? "ka-GE" : language === "de" ? "de-DE" : "en";
  const [conversations, setConversations] = useState<Conversation[]>([]); const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]); const [text, setText] = useState("");
  const [consented, setConsented] = useState(false); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [deep, setDeep] = useState(false);
  const [conversationLoading, setConversationLoading] = useState(false);
  const [applying, setApplying] = useState<string | null>(null); const [savedSuggestion, setSavedSuggestion] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [canClose, setCanClose] = useState(false); const [shelf, setShelf] = useState<"active" | "closed">("active");
  const bottom = useRef<HTMLDivElement>(null);
  const compose = useRef<HTMLTextAreaElement>(null);
  const loadConversations = useCallback(async () => {
    const response = await fetch("/api/ai/coach"); const data = await response.json();
    if (!response.ok) throw new Error(); setConversations(data.conversations); setConsented(data.consented); setCanClose(Boolean(data.canClose));
    return data as { conversations: Conversation[]; consented: boolean };
  }, []);
  const openConversation = useCallback(async (id: string | null) => {
    setSelected(id); setMessages([]); setError("");
    if (!id) { setConversationLoading(false); return; }
    setConversationLoading(true);
    try { const response = await fetch(`/api/ai/coach?conversation_id=${encodeURIComponent(id)}`); const data = await response.json(); if (!response.ok) throw new Error(); setMessages(data.messages); }
    catch { setError(t("coach.loadError")); }
    finally { setConversationLoading(false); }
  }, [t]);
  useEffect(() => {
    let active = true;
    void loadConversations().then((data) => {
      if (!active) return;
      const latest = data.conversations.find((item) => !item.closed_at);
      if (latest) void openConversation(latest.id);
    }).catch(() => { if (active) setError(t("coach.loadError")); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadConversations, openConversation, t]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);

  async function sendMessage(value = text) {
    const message = value.trim(); if (!message || busy || loading || conversationLoading || !consented) return;
    setBusy(true); setError("");
    const optimistic: Message = { id: `pending-${Date.now()}`, role: "user", content: message, context_labels: [], created_at: new Date().toISOString() };
    setMessages((current) => [...current, optimistic]); setText("");
    if (compose.current) compose.current.style.height = "auto";
    try {
      const response = await fetch("/api/ai/coach", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message, conversation_id: selected, day: localDayBounds(), language, deep }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.code === "ai_consent_required" ? t("coach.consentRequired") : data.error || t("coach.sendError"));
      setSelected(data.conversation_id);
      setMessages((current) => [...current.filter((item) => item.id !== optimistic.id), optimistic, { ...data.message, suggested_workout: data.suggested_workout, plan_request: data.plan_request }]);
      await loadConversations();
      if (data.needs_professional_assessment) setError(t("coach.professionalAssessment"));
    } catch (cause) {
      setMessages((current) => current.filter((item) => item.id !== optimistic.id)); setText(message);
      setError(cause instanceof Error ? cause.message : t("coach.sendError"));
    } finally { setBusy(false); }
  }

  async function setClosed(id: string, closed: boolean) {
    setError("");
    try {
      const response = await fetch("/api/ai/coach", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, closed }) });
      if (!response.ok) throw new Error();
      await loadConversations();
      if (closed && id === selected) { setSelected(null); setMessages([]); }
    } catch { setError(t("coach.closeError")); }
  }
  const current = conversations.find((item) => item.id === selected);
  const shelved = conversations.filter((item) => Boolean(item.closed_at) === (shelf === "closed"));

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); void sendMessage();
  }

  const quickActions = [
    { key: "workout", icon: Dumbbell },
    { key: "nutrition", icon: Utensils },
    { key: "progress", icon: Weight },
    { key: "meal", icon: Sparkles },
    { key: "recovery", icon: MoonStar },
  ] as const;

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

  return <div className={`coach-layout ${historyOpen ? "history-open" : ""}`}>
    {historyOpen && <aside className="conversation-panel"><div className="history-panel-head"><span>{t("coach.historyTitle")}</span><button type="button" className="history-close" onClick={() => setHistoryOpen(false)} aria-label={t("coach.closeHistory")}>×</button></div><button className="secondary-button new-chat" onClick={() => { setSelected(null); setMessages([]); setError(""); setHistoryOpen(false); }}><Plus size={15}/>{t("coach.newConversation")}</button>{canClose && <div className="segmented chat-shelf" role="tablist">{(["active", "closed"] as const).map((value) => <button type="button" role="tab" key={value} aria-selected={shelf === value} className={shelf === value ? "on" : ""} onClick={() => setShelf(value)}>{t(`coach.shelf.${value}`)} {conversations.filter((item) => Boolean(item.closed_at) === (value === "closed")).length}</button>)}</div>}<div className="conversation-list">{shelved.length ? shelved.map((conversation) => <div className="conversation-row" key={conversation.id}><button type="button" className={`conversation-item ${selected === conversation.id ? "active" : ""}`} onClick={() => { void openConversation(conversation.id); setHistoryOpen(false); }}><MessageCircle size={14}/><span>{conversation.title}</span></button>{canClose && <button type="button" className="conversation-toggle" aria-label={`${t(conversation.closed_at ? "coach.reopen" : "coach.close")}: ${conversation.title}`} title={t(conversation.closed_at ? "coach.reopen" : "coach.close")} onClick={() => void setClosed(conversation.id, !conversation.closed_at)}>{conversation.closed_at ? <ArchiveRestore size={15}/> : <Archive size={15}/>}</button>}</div>) : <p className="history-empty">{t(shelf === "closed" ? "coach.closedEmpty" : "coach.historyEmpty")}</p>}</div></aside>}
    <section className="coach-chat"><header className="coach-chat-head"><div className="coach-avatar"><Sparkles size={19}/></div><div className="coach-heading-copy"><strong>{t("coach.chatTitle")}</strong><span>{t("coach.personalTrainer")}</span></div><span className={`coach-ready ${consented ? "ready" : "setup"}`}><i/>{consented ? t("coach.ready") : t("coach.setupNeeded")}</span><button type="button" className="coach-history-button" onClick={() => setHistoryOpen((open) => !open)} aria-label={t("coach.historyTitle")} aria-expanded={historyOpen}><History size={15}/><span>{t("coach.historyTitle")}</span><b>{conversations.length}</b></button></header>
      {!consented && !loading && <div className="consent-warning">{t("coach.consentRequired")} <a href="/onboarding">{t("coach.openProfile")}</a></div>}
      <div className="chat-messages" role="log" aria-live="polite" aria-busy={busy || loading || conversationLoading}>{loading || conversationLoading ? <div className="record-empty"><LoaderCircle className="spin" size={19}/>{t("common.loading")}</div> : messages.length === 0 ? <div className="chat-empty"><span><Sparkles size={21}/></span><strong>{t("coach.emptyTitle")}</strong><p>{t("coach.emptyBody")}</p><div className="coach-quick-actions">{quickActions.map(({ key, icon: Icon }) => <button type="button" key={key} disabled={!consented || busy} onClick={() => void sendMessage(t(`coach.prompt.${key}`))}><Icon size={15}/>{t(`coach.quick.${key}`)}</button>)}</div></div> : messages.map((message) => <article className={`chat-message ${message.role}`} key={message.id}>{message.role === "assistant" && <span className="message-avatar"><Sparkles size={13}/></span>}<div className="chat-message-content"><div className="chat-role">{message.role === "assistant" ? t("coach.chatTitle") : t("coach.you")}</div><MessageContent content={message.content}/>{message.context_labels?.length > 0 && <div className="context-tags">{message.context_labels.map((label) => <span key={label}>{label}</span>)}</div>}{message.plan_request && <div className="coach-workout-suggestion"><SchedulePlanner request={message.plan_request} t={t} locale={locale}/></div>}{message.role === "assistant" && message.suggested_workout && <div className="coach-workout-suggestion"><div className="coach-suggestion-title"><Dumbbell size={15}/><strong>{message.suggested_workout.title}</strong></div><div className="coach-suggestion-exercises">{message.suggested_workout.exercises.map((exercise) => <span key={exercise.exercise_id}>{exercise.exercise_name} <small>{exercise.target_sets} × {exercise.target_reps}</small></span>)}</div><button className="secondary-button" disabled={applying === message.id || savedSuggestion === message.id} onClick={() => void saveSuggestedWorkout(message)}>{savedSuggestion === message.id ? <CheckCircle2 size={14}/> : applying === message.id ? <LoaderCircle className="spin" size={14}/> : <Plus size={14}/>} {savedSuggestion === message.id ? t("coach.appliedWorkout") : t("coach.applyWorkout")}</button></div>}<time dateTime={message.created_at}>{new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(message.created_at))}</time></div></article>)}{busy && <div className="chat-thinking"><span className="typing-indicator"><i/><i/><i/></span>{t("coach.thinking")}</div>}<div ref={bottom}/></div>
      {!loading && !conversationLoading && messages.length > 0 && <div className="coach-quick-actions compact">{quickActions.map(({ key, icon: Icon }) => <button type="button" key={key} disabled={!consented || busy} onClick={() => void sendMessage(t(`coach.prompt.${key}`))}><Icon size={14}/>{t(`coach.quick.${key}`)}</button>)}</div>}
      {canClose && current && !conversationLoading && <div className="chat-state">{current.closed_at && <span>{t("coach.closedNote")}</span>}<button type="button" className="secondary-button" disabled={busy} onClick={() => void setClosed(current.id, !current.closed_at)}>{current.closed_at ? <ArchiveRestore size={15}/> : <Archive size={15}/>}{t(current.closed_at ? "coach.reopen" : "coach.close")}</button></div>}
      {error && <div className="chat-error" role="alert">{error}</div>}
      <form className="chat-compose" onSubmit={send}><label className="coach-deep"><input type="checkbox" checked={deep} onChange={(event) => setDeep(event.target.checked)}/>{t("coach.deep")}</label><div className="chat-compose-shell"><textarea ref={compose} rows={1} value={text} onChange={(event) => { setText(event.target.value); event.currentTarget.style.height = "auto"; event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 150)}px`; }} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!busy && text.trim()) void sendMessage(); } }} maxLength={3000} aria-label={t("coach.messageHint")} placeholder={t("coach.messageHint")} disabled={busy || loading || conversationLoading || !consented}/><button disabled={busy || loading || conversationLoading || !consented || !text.trim()} aria-label={t("coach.send")}>{busy ? <LoaderCircle className="spin" size={18}/> : <Send size={18}/>}</button></div><small>{t("coach.disclaimer")}</small></form>
    </section></div>;
}

function MessageContent({ content }: { content: string }) {
  const inline = (text: string) => text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    return part;
  });
  return <div className="message-formatted">{content.split("\n").map((line, index) => {
    const value = line.trim();
    if (!value) return <div className="message-line-space" key={index}/>;
    const heading = value.match(/^#{1,3}\s+(.+)$/);
    if (heading) return <h4 key={index}>{inline(heading[1])}</h4>;
    const bullet = value.match(/^[-*]\s+(.+)$/);
    if (bullet) return <div className="message-list-item" key={index}><i/>{inline(bullet[1])}</div>;
    const ordered = value.match(/^\d+[.)]\s+(.+)$/);
    if (ordered) return <div className="message-list-item numbered" key={index}><i>{value.match(/^\d+/)?.[0]}</i>{inline(ordered[1])}</div>;
    return <p key={index}>{inline(value)}</p>;
  })}</div>;
}
