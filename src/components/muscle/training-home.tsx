"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Flame, LoaderCircle, Play, Sparkles } from "lucide-react";
import { MuscleMap } from "./muscle-map";
import { PlanList } from "./plan-list";
import { TodayStats } from "@/components/dashboard/today-stats";
import { candidates, excessive, findExercise, generateWorkout, groupStat, muscleStats, neglected, planDay, planItem, recommendToday, weekPlan, weekStreak, type CheckIn, type DayKey, type EngineProfile, type EngineSession, type Plan, type PlanItem } from "@/lib/coach-engine";
import { groupOf, type Region } from "@/lib/muscles";
import { localDateString } from "@/lib/local-date";

type Session = EngineSession & { id: string; workouts: { title: string } | { title: string }[] | null };
type Data = { sessions: Session[]; active: Session | null; profile: EngineProfile; checkIn: CheckIn; planned: { id: string; title: string; scheduled_for: string | null }[] };
type Targets = { calories: number | null; protein_g: number | null; carbs_g?: number | null; fat_g?: number | null } | null;

export function TrainingHome({ mode, t, locale, language, greeting = "", targets = null, onNavigate }: { mode: "home" | "muscles"; t: (key: string) => string; locale: string; language: string; greeting?: string; targets?: Targets; onNavigate: (section: "Workout" | "Nutrition" | "Profile" | "AI Coach") => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<Region | null>(null);
  const [day, setDay] = useState<DayKey | null>(null);
  const [seed, setSeed] = useState(0);
  const [avoid, setAvoid] = useState<string[]>([]);
  const [edited, setEdited] = useState<PlanItem[] | null>(null);
  const [aiNote, setAiNote] = useState("");
  const [busy, setBusy] = useState<"" | "start" | "save" | "ai">("");
  const [message, setMessage] = useState("");
  const panel = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [sessionResponse, profileResponse, recoveryResponse] = await Promise.all([fetch("/api/workout-sessions"), fetch("/api/profile"), fetch("/api/recovery")]);
      const workoutResponse = await fetch("/api/workouts");
      const planned = workoutResponse.ok ? (await workoutResponse.json() as { workouts: Data["planned"] }).workouts : [];
      if (!sessionResponse.ok || (!profileResponse.ok && profileResponse.status !== 404)) throw new Error();
      const sessions = await sessionResponse.json() as { sessions: Session[]; active: Session | null };
      const profile = profileResponse.ok ? (await profileResponse.json() as { profile: EngineProfile }).profile : {};
      const recovery = recoveryResponse.ok ? (await recoveryResponse.json() as { entries: NonNullable<CheckIn>[] }).entries[0] : null;
      setData({ sessions: sessions.sessions, active: sessions.active, profile, checkIn: recovery, planned });
    } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const view = useMemo(() => {
    if (!data) return null;
    const stats = muscleStats(data.sessions);
    const today = recommendToday(data.sessions, data.profile, { checkIn: data.checkIn, seed });
    return { stats, today, week: weekPlan(today.day, data.profile, today.trainedToday) };
  }, [data, seed]);

  const plan: Plan | null = useMemo(() => {
    if (!data || !view) return null;
    if (selected) return generateWorkout(groupOf(selected), data.sessions, data.profile, { seed, avoid, focus: selected, checkIn: data.checkIn });
    const items = day ? planDay(day, data.sessions, data.profile, { checkIn: data.checkIn, seed }) : view.today.items;
    return { group: null, items, light: false, notes: [] };
  }, [data, view, selected, day, seed, avoid]);
  const items = edited ?? plan?.items ?? [];

  function reset() { setEdited(null); setAiNote(""); setMessage(""); setAvoid([]); }
  function selectMuscle(region: Region) {
    reset(); setSelected(region);
    window.setTimeout(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }
  function showDay(key: DayKey | null) { reset(); setSelected(null); setDay(key); }
  function regenerate() { setAvoid(items.map((item) => item.slug)); setEdited(null); setAiNote(""); setMessage(""); setSeed((value) => value + 1); }
  function replace(index: number) {
    if (!data) return;
    const current = items[index]!;
    const group = groupOf(current.region);
    const pool = candidates(group, data.sessions, data.profile, { focus: selected ?? undefined }).filter((exercise) => exercise.slug === current.slug || !items.some((item) => item.slug === exercise.slug));
    // Walk the list in order so repeated taps visit every alternative.
    const sorted = [...pool].sort((a, b) => a.slug.localeCompare(b.slug));
    const next = sorted[(sorted.findIndex((exercise) => exercise.slug === current.slug) + 1) % sorted.length];
    if (!next || next.slug === current.slug) { setMessage(t("ai.noAlternative")); return; }
    const replacement = planItem(next, group, data.sessions, data.profile, { light: Boolean(plan?.light), tired: false });
    setMessage(""); setEdited(items.map((item, i) => i === index ? replacement : item));
  }

  const title = selected ? t(`muscle.${groupOf(selected)}`) : t(`ai.day.${day ?? view?.today.day ?? "full"}`);

  async function save(): Promise<string | null> {
    const response = await fetch("/api/workouts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      title, scheduled_for: localDateString(), notes: "FORM AI",
      exercises: items.map((item) => ({ exercise_name: item.name, target_sets: item.sets, target_reps: item.reps, rest_seconds: item.rest, technique: t(`cue.${findExercise(item.slug)?.pattern ?? "press"}`) })),
    }) });
    if (!response.ok) return null;
    window.dispatchEvent(new Event("formai:data-change"));
    return (await response.json() as { workout: { id: string } }).workout.id;
  }
  async function saveOnly() {
    setBusy("save"); setMessage("");
    try { setMessage(await save() ? t("ai.saved") : t("workout.saveError")); }
    catch { setMessage(t("workout.saveError")); }
    finally { setBusy(""); }
  }
  async function start() {
    setBusy("start"); setMessage("");
    try {
      const id = await save();
      const response = id ? await fetch("/api/workout-sessions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ workout_id: id }) }) : null;
      if (response?.ok) onNavigate("Workout"); else setMessage(response?.status === 409 ? t("ai.activeExists") : t("ai.startFailed"));
    } catch { setMessage(t("ai.startFailed")); }
    finally { setBusy(""); }
  }
  async function startPlanned(id: string) {
    setBusy("start"); setMessage("");
    try {
      const response = await fetch("/api/workout-sessions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ workout_id: id }) });
      if (response.ok) onNavigate("Workout"); else setMessage(t(response.status === 409 ? "ai.activeExists" : "ai.startFailed"));
    } catch { setMessage(t("ai.startFailed")); }
    finally { setBusy(""); }
  }
  async function refine() {
    if (!selected) return;
    setBusy("ai"); setMessage("");
    try {
      const response = await fetch("/api/ai/workout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ group: groupOf(selected), focus: selected, language }) });
      const result = await response.json();
      if (!response.ok || result.source !== "ai") { setMessage(t(result.code === "ai_consent_required" ? "ai.aiConsent" : "ai.aiFailed")); return; }
      setEdited(result.plan.items); setAiNote(result.reason);
    } catch { setMessage(t("ai.aiFailed")); }
    finally { setBusy(""); }
  }
  if (failed) return <div className="home-state"><p>{t("ai.loadFailed")}</p><button type="button" className="secondary-button" onClick={() => void load()}>{t("ai.retry")}</button></div>;
  if (!data || !view || !plan) return <div className="home-state"><LoaderCircle className="spin" size={22}/>{t("common.loading")}</div>;

  const stat = selected ? groupStat(view.stats, groupOf(selected)) : null;
  const lapsed = neglected(view.stats), heavy = excessive(view.stats);
  const showRest = !selected && !day && view.today.rest;
  const dayName = (offset: number) => new Intl.DateTimeFormat(locale, { weekday: "short" }).format(new Date(Date.now() + offset * 86400000));
  const sessionTitle = (session: Session) => (Array.isArray(session.workouts) ? session.workouts[0]?.title : session.workouts?.title) ?? t("workout.session");
  const recent = data.sessions.filter((session) => session.completed_at && session.workout_sets.length).slice(0, 4);

  const resume = data.active && <button type="button" className="resume-bar" onClick={() => onNavigate("Workout")}><Play size={16}/>{t("ai.resume")}<ArrowRight size={16}/></button>;
  const trainedIds = new Set(data.sessions.filter((session) => session.completed_at).map((session) => (session as Session & { workout_id?: string }).workout_id));
  const todays = data.planned.filter((workout) => workout.scheduled_for === localDateString() && !trainedIds.has(workout.id));
  // Once something is on the calendar, the week shows that instead of the automatic suggestion.
  const upcoming = Array.from({ length: 7 }, (_, offset) => { const date = localDateString(new Date(Date.now() + offset * 86400000)); return { offset, title: data.planned.find((workout) => workout.scheduled_for === date)?.title ?? null }; });
  const calendarWeek = upcoming.some((entry) => entry.title) ? upcoming : null;
  const planColumn = (
      <section className="plan-column" ref={panel} aria-live="polite">
        {selected && <button type="button" className="back-today" onClick={() => showDay(null)}>← {t("ai.today")}</button>}
        <span className="plan-kicker">{selected ? t("stat.title") : day ? t("home.week") : t("ai.today")}</span>
        <h2>{showRest ? t("ai.restTitle") : title}</h2>
        {selected && <p className="plan-focus">{t(`muscle.${selected}`)}</p>}
        {stat && <>
          <p className={`status-pill status-${stat.status}`}>{t(`muscle.status.${stat.status}`)}{stat.readyInHours > 0 ? ` · ${t("stat.ready").replace("{h}", String(stat.readyInHours))}` : ""}</p>
          <dl className="muscle-numbers">
            <div><dt>{t("stat.last")}</dt><dd>{stat.lastTrained ? new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(new Date(stat.lastTrained)) : t("stat.never")}</dd></div>
            <div><dt>{t("stat.frequency")}</dt><dd>{stat.sessions28d}</dd></div>
            <div><dt>{t("stat.sets")}</dt><dd>{stat.sets7d}</dd></div>
            <div><dt>{t("stat.reps")}</dt><dd>{stat.reps7d}</dd></div>
            <div><dt>{t("stat.volume")}</dt><dd>{stat.volume7d.toLocaleString(locale)} kg</dd></div>
            <div><dt>{t("stat.effort")}</dt><dd>{stat.effort7d ? `${stat.effort7d}/10` : "—"}</dd></div>
            <div><dt>{t("stat.progress")}</dt><dd>{stat.progression === null ? "—" : `${stat.progression > 0 ? "+" : ""}${stat.progression}%`}</dd></div>
          </dl>
          <p className="fineprint">{t("stat.estimate")}</p>
        </>}
        {!selected && !day && view.today.trainedToday && !view.today.rest && <p className="plan-note">{t("ai.doneToday")}</p>}
        {showRest ? <p className="plan-note">{t(view.today.pain ? "ai.restPain" : "ai.restTired")}</p> : <>
          {plan.notes.map((note) => <p className="plan-note" key={note}>{t(`ai.note.${note}`)}</p>)}
          {items.length === 0 ? <p className="plan-note">{t("ai.empty")}</p> : <>
            <p className="fineprint">{aiNote ? `${t("ai.source.ai")} ${aiNote}` : t("ai.source.engine")}</p>
            <button type="button" className="start-button" disabled={Boolean(busy) || Boolean(data.active)} onClick={() => void start()}>{busy === "start" ? <LoaderCircle className="spin" size={18}/> : <Play size={18}/>}{t("ai.start")}</button>
            <PlanList items={items} onReplace={replace} t={t}/>
            <div className="plan-actions">
              <button type="button" className="secondary-button" disabled={Boolean(busy)} onClick={() => void saveOnly()}>{t("ai.save")}</button>
              <button type="button" className="secondary-button" disabled={Boolean(busy)} onClick={regenerate}>{t("ai.regenerate")}</button>
              {selected && <button type="button" className="secondary-button" disabled={Boolean(busy)} onClick={() => void refine()}>{busy === "ai" ? <LoaderCircle className="spin" size={14}/> : <Sparkles size={14}/>}{t("ai.refine")}</button>}
            </div>
          </>}
        </>}
        {message && <p className="plan-message" role="status">{message}</p>}
        {mode === "home" && <button type="button" className="text-link" onClick={() => onNavigate("Workout")}>{t("home.openMap")} <ArrowRight size={14}/></button>}
      </section>
  );

  if (mode === "muscles") return <div className="training-home">
    {resume}
    <div className={selected ? "home-main" : "home-main single"}>
      <section className="map-column"><MuscleMap female={(data.profile as { sex?: string | null }).sex === "female"} stats={view.stats} selected={selected} onSelect={selectMuscle} t={t}/><p className="map-hint">{t("ai.pickMuscle")}</p></section>
      {selected && planColumn}
    </div>
  </div>;

  return <div className="training-home">
    <header className="home-head"><div><h1>{greeting}</h1><p>{new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric" }).format(new Date())}</p></div><span className="streak"><Flame size={16}/><b>{weekStreak(data.sessions)}</b> {t("home.streak")}</span></header>
    {resume}
    <TodayStats targets={targets} weightKg={Number((data.profile as { current_weight_kg?: number | null }).current_weight_kg) || null} t={t} locale={locale} onNavigate={onNavigate}/>
    {todays.map((workout) => <section className="home-block planned-today" key={workout.id}><span><small>{t("cal.today")}</small><b>{workout.title}</b></span><button type="button" className="start-button" disabled={Boolean(busy) || Boolean(data.active)} onClick={() => void startPlanned(workout.id)}><Play size={16}/>{t("ai.start")}</button></section>)}
    {(todays.length === 0 || day) && planColumn}

    <section className="home-block"><h3>{t("home.week")}</h3><div className="week-strip">{calendarWeek ? calendarWeek.map((entry) => <button type="button" key={entry.offset} disabled={!entry.title} className={`${entry.title ? "train" : ""} ${entry.offset === 0 ? "today" : ""}`} onClick={() => onNavigate("Workout")}><span>{dayName(entry.offset)}</span><b>{entry.title ?? t("home.restDay")}</b></button>) : view.week.map((entry) => <button type="button" key={entry.offset} disabled={!entry.day} className={`${entry.day ? "train" : ""} ${entry.offset === 0 ? "today" : ""}`} onClick={() => showDay(entry.offset === 0 ? null : entry.day)}><span>{dayName(entry.offset)}</span><b>{entry.day ? t(`ai.day.${entry.day}`) : t("home.restDay")}</b></button>)}</div></section>

    <div className="home-columns">
      <section className="home-block"><h3>{t("home.advice")}</h3>{lapsed.length === 0 && heavy.length === 0 ? <p>{recent.length ? t("home.balanced") : t("home.adviceEmpty")}</p> : <>{lapsed.length > 0 && <p>{t("home.neglected")} {lapsed.slice(0, 4).map((group) => t(`muscle.${group}`)).join(", ")}</p>}{heavy.length > 0 && <p>{t("home.excess")} {heavy.map((group) => t(`muscle.${group}`)).join(", ")}</p>}</>}<button type="button" className="text-link" onClick={() => onNavigate("AI Coach")}>{t("coach.chatTitle")} <ArrowRight size={14}/></button></section>
      <section className="home-block"><h3>{t("home.recent")}</h3>{recent.length ? <ul className="plain-list">{recent.map((session) => <li key={session.id}><span>{sessionTitle(session)}<small>{new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(new Date(session.started_at))}</small></span><b>{session.workout_sets.length} {t("ai.sets")}</b></li>)}</ul> : <p>{t("home.recentEmpty")}</p>}</section>
    </div>
  </div>;
}
