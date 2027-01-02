"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Activity, CalendarDays, CheckCircle2, Dumbbell, LoaderCircle, Pencil, Plus, TimerReset, Trash2 } from "lucide-react";
import { DeleteConfirmDialog } from "@/components/dashboard/delete-confirm-dialog";
import { ExerciseHelp } from "@/components/muscle/plan-list";
import { suggestWeight } from "@/lib/coach-engine";
import { CalendarPanel } from "@/components/muscle/calendar-panel";
import { ProgramsPanel } from "@/components/muscle/programs-panel";
import { alternatives, restAfter, setExerciseName } from "@/lib/training";
import { TrainingHome } from "@/components/muscle/training-home";
import { useLanguage } from "@/components/language-provider";
import { RecoveryCheckIn } from "@/components/sections/recovery-checkin";

type Exercise = { id: string; exercise_name: string; target_sets: number; target_reps: string; rest_seconds: number; technique: string | null; sort_order: number; exercise_id?: string | null; superset_group?: number | null };
type Workout = { id: string; title: string; scheduled_for: string | null; notes: string | null; workout_exercises: Exercise[] };
type ExerciseDraft = { id?: string; superset_group: string; exercise_id: string; exercise_name: string; target_sets: string; target_reps: string; rest_seconds: string; technique: string };
type LibraryExercise = { id: string; name: string; description: string | null; muscle_groups: string[]; equipment: string[]; difficulty: string | null };
type LoggedSet = { id: string; workout_exercise_id: string; set_number: number; reps: number | null; weight_kg: number | null; effort_rating: number | null; completed_at: string | null; exercise_name?: string | null; workout_exercises?: { exercise_name: string } | null };
type Session = { id: string; workout_id: string; started_at: string; completed_at: string | null; workout_sets: LoggedSet[] };
type SessionHistory = Session & { workouts: { title: string } | null };

const emptyRow: ExerciseDraft = { exercise_id: "", exercise_name: "", superset_group: "", target_sets: "3", target_reps: "8–12", rest_seconds: "90", technique: "" };

type Tab = "muscles" | "calendar" | "mine" | "programs";

export function WorkoutSection({ t, onNavigate }: { t: (key: string) => string; onNavigate: (section: "Nutrition" | "Profile" | "AI Coach") => void }) {
  const { language } = useLanguage();
  const locale = language === "ka" ? "ka-GE" : language === "de" ? "de-DE" : "en";
  const [tab, setTab] = useState<Tab>("muscles");
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [history, setHistory] = useState<SessionHistory[]>([]);
  const [library, setLibrary] = useState<LibraryExercise[]>([]);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [rows, setRows] = useState<ExerciseDraft[]>([{ ...emptyRow }]);
  const [busy, setBusy] = useState(false); const [generating, setGenerating] = useState(false); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteWorkoutId, setDeleteWorkoutId] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [response, sessionResponse, libraryResponse] = await Promise.all([fetch("/api/workouts"), fetch("/api/workout-sessions"), fetch("/api/exercises")]);
      const data = await response.json(); const sessionData = await sessionResponse.json(); const libraryData = await libraryResponse.json();
      if (!response.ok || !sessionResponse.ok || !libraryResponse.ok) throw new Error(data.error || sessionData.error || libraryData.error);
      setWorkouts(data.workouts); setActiveSession(sessionData.active); if (sessionData.active) setTab("mine"); setHistory(sessionData.sessions.filter((session: SessionHistory) => Boolean(session.completed_at))); setLibrary(libraryData.exercises);
    }
    catch { setError(t("workout.loadError")); }
    finally { setLoading(false); }
  }, [t]);
  useEffect(() => { void load(); }, [load]);

  function changeRow(index: number, key: keyof ExerciseDraft, value: string) {
    setRows((current) => current.map((row, i) => {
      if (i !== index) return row;
      if (key === "exercise_name") { const match = library.find((exercise) => exercise.name.toLocaleLowerCase() === value.toLocaleLowerCase()); return { ...row, exercise_name: value, exercise_id: match?.id ?? "", technique: match?.description ?? row.technique }; }
      return { ...row, [key]: value };
    }));
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch(editingId ? `/api/workouts?id=${encodeURIComponent(editingId)}` : "/api/workouts", { method: editingId ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        title, scheduled_for: date || null, exercises: rows.map((row) => ({ ...row, exercise_id: row.exercise_id || null, superset_group: row.superset_group ? Number(row.superset_group) : null, target_sets: Number(row.target_sets), rest_seconds: Number(row.rest_seconds) })),
      }) });
      if (!response.ok) throw new Error((await response.json()).error);
      resetForm();
      await load(); window.dispatchEvent(new Event("formai:data-change"));
    } catch (cause) { setError(cause instanceof Error && cause.message ? cause.message : t("workout.saveError")); }
    finally { setBusy(false); }
  }
  function resetForm() { setEditingId(null); setTitle(""); setDate(""); setRows([{ ...emptyRow }]); }
  function edit(workout: Workout) {
    setError(""); setEditingId(workout.id); setTitle(workout.title); setDate(workout.scheduled_for ?? "");
    setRows([...workout.workout_exercises].sort((a, b) => a.sort_order - b.sort_order).map((exercise) => ({ id: exercise.id, exercise_id: exercise.exercise_id ?? "", exercise_name: exercise.exercise_name, superset_group: exercise.superset_group ? String(exercise.superset_group) : "", target_sets: String(exercise.target_sets), target_reps: exercise.target_reps, rest_seconds: String(exercise.rest_seconds), technique: exercise.technique ?? "" })));
    document.getElementById("workout-form")?.scrollIntoView({ behavior: "smooth" });
  }
  async function removeSet(id: string) {
    try {
      const response = await fetch(`/api/workout-sessions/sets?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!response.ok) { setError(t("training.setDeleteError")); return; }
      setActiveSession((current) => current ? { ...current, workout_sets: current.workout_sets.filter((set) => set.id !== id) } : current);
    } catch { setError(t("training.setDeleteError")); }
  }
  async function remove(id: string) {
    try { const response = await fetch(`/api/workouts?id=${encodeURIComponent(id)}`, { method: "DELETE" }); if (!response.ok) throw new Error(); if (id === editingId) resetForm(); await load(); window.dispatchEvent(new Event("formai:data-change")); }
    catch { setError(t("workout.deleteError")); }
  }
  async function start(workoutId: string) {
    setBusy(true); setError("");
    try { const response = await fetch("/api/workout-sessions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ workout_id: workoutId }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error); setActiveSession(data.session); window.dispatchEvent(new Event("formai:data-change")); }
    catch (cause) { setError(cause instanceof Error ? cause.message : t("workout.startError")); }
    finally { setBusy(false); }
  }
  async function logSet(exercise: Exercise, reps: number, weight: number | null, effortRating: number | null): Promise<boolean> {
    if (!activeSession) return false;
    const setNumber = (activeSession.workout_sets ?? []).filter((set) => set.workout_exercise_id === exercise.id).reduce((max, set) => Math.max(max, set.set_number), 0) + 1;
    try {
      const response = await fetch("/api/workout-sessions/sets", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ session_id: activeSession.id, workout_exercise_id: exercise.id, set_number: setNumber, reps, weight_kg: weight, effort_rating: effortRating }) });
      const data = await response.json(); if (!response.ok) { setError(data.error || t("workout.setError")); return false; }
      setActiveSession((current) => current ? { ...current, workout_sets: [...current.workout_sets, data.set] } : current);
      return true;
    } catch { setError(t("workout.setError")); return false; }
  }
  async function finishSession() {
    if (!activeSession) return;
    setBusy(true);
    try {
      const response = await fetch("/api/workout-sessions", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ session_id: activeSession.id }) });
      if (!response.ok) { setError(t("workout.finishError")); return; }
      setActiveSession(null); await load(); window.dispatchEvent(new Event("formai:data-change"));
    } catch { setError(t("workout.finishError")); }
    finally { setBusy(false); }
  }
  async function generateWorkout() {
    setGenerating(true); setError("");
    try {
      const response = await fetch("/api/workouts/generate", { method: "POST" }); const data = await response.json();
      if (!response.ok) throw new Error(data.code === "ai_consent_required" ? t("workout.consentRequired") : data.code === "profile_missing" ? t("workout.profileRequired") : data.code === "ai_temporarily_unavailable" ? t("workout.aiBusy") : data.error || t("workout.generateError"));
      setEditingId(null); setTitle(data.workout.title); setDate(""); setRows(data.workout.exercises.map((exercise: ExerciseDraft) => ({ superset_group: "", exercise_id: exercise.exercise_id, exercise_name: exercise.exercise_name, target_sets: String(exercise.target_sets), target_reps: exercise.target_reps, rest_seconds: String(exercise.rest_seconds), technique: exercise.technique })));
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("workout.generateError")); }
    finally { setGenerating(false); }
  }

  async function openSession() { await load(); setTab("mine"); window.scrollTo({ top: 0 }); }

  return <>
    <div className="segmented" role="tablist" aria-label={t("nav.workout")}>{(["muscles", "calendar", "mine", "programs"] as const).map((value) => <button type="button" role="tab" key={value} aria-selected={tab === value} className={tab === value ? "on" : ""} onClick={() => setTab(value)}>{t(`workout.tab.${value}`)}</button>)}</div>
    {tab === "muscles" && <div className="workout-muscles">
      <TrainingHome mode="muscles" t={t} locale={locale} language={language} onNavigate={(section) => { if (section === "Workout") void openSession(); else onNavigate(section); }}/>
      <RecoveryCheckIn t={t}/>
    </div>}
    {tab === "calendar" && <>{error && <p className="form-error workout-error">{error}</p>}<CalendarPanel workouts={workouts} doneIds={new Set(history.map((session) => session.workout_id))} busy={busy || Boolean(activeSession)} onStart={(id) => { void start(id).then(() => setTab("mine")); }} onDelete={setDeleteWorkoutId} onSaved={load} t={t} locale={locale}/></>}
    {tab === "programs" && <ProgramsPanel sessions={history} onStarted={async () => { await load(); }} t={t}/>}
    {tab === "mine" && <div className="records-layout">
    {activeSession && workouts.find((workout) => workout.id === activeSession.workout_id) && <div className="active-session-wrap"><ActiveSession session={activeSession} workout={workouts.find((workout) => workout.id === activeSession.workout_id)!} history={history} logSet={logSet} removeSet={removeSet} finish={finishSession} busy={busy} t={t}/></div>}
    <section className="records-main"><div className="records-heading"><div><div className="feature-label"><Dumbbell size={15}/>{t("workout.label")}</div><h2>{t("workout.listTitle")}</h2><p>{t("workout.listBody")}</p></div></div>
      {error && <p className="form-error workout-error">{error}</p>}{loading ? <div className="record-empty"><LoaderCircle className="spin" size={19}/>{t("common.loading")}</div> : workouts.length === 0 ? <div className="record-empty"><div className="empty-symbol"><CalendarDays size={19}/></div><strong>{t("workout.emptyTitle")}</strong><p>{t("workout.emptyBody")}</p></div> : <div className="record-list">{workouts.map((workout) => { const orderedExercises = [...(workout.workout_exercises ?? [])].sort((a,b) => a.sort_order-b.sort_order); const plannedSets = orderedExercises.reduce((sum, exercise) => sum + exercise.target_sets, 0); return <article className="record-card workout-plan-card" key={workout.id}><div className="workout-plan-art" aria-hidden="true"><Dumbbell size={30}/><span>{orderedExercises.length} {t("workout.exercises")}</span></div><div className="record-card-head"><div><span className="record-date">{workout.scheduled_for ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(`${workout.scheduled_for}T12:00:00`)) : t("workout.noDate")}</span><h3>{workout.title}</h3><span className="workout-plan-stat">{plannedSets} {t("workout.sets")} · {orderedExercises.length} {t("workout.exercises")}</span></div><div className="record-actions"><button className="secondary-button" disabled={busy || Boolean(activeSession)} onClick={() => void start(workout.id)}><Activity size={13}/>{t("workout.start")}</button><button type="button" className="secondary-button" disabled={activeSession?.workout_id === workout.id} onClick={() => edit(workout)}><Pencil size={13}/>{t("training.edit")}</button><button className="record-delete" onClick={() => setDeleteWorkoutId(workout.id)} aria-label={t("common.delete")}><Trash2 size={15}/></button></div></div><div className="exercise-list">{orderedExercises.map((exercise) => <div key={exercise.id} className="exercise-line"><Dumbbell size={14}/><span><b>{exercise.superset_group ? `${"ABC"[exercise.superset_group - 1]} · ` : ""}{exercise.exercise_name}</b><small>{exercise.target_sets} × {exercise.target_reps} · {exercise.rest_seconds}s {t("workout.rest")}</small></span></div>)}</div>{workout.notes && <p className="record-notes">{workout.notes}</p>}</article>; })}</div>}
      {history.length > 0 && <><div className="records-heading compact-heading"><div><h2>{t("workout.history")}</h2></div></div><div className="record-list">{history.slice(0, 12).map((session) => <article className="record-card session-history" key={session.id}><div className="record-card-head"><div><span className="record-date">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(session.started_at))}</span><h3>{session.workouts?.title ?? t("workout.session")}</h3></div><span>{session.workout_sets.length} {t("workout.setsLogged")}</span></div></article>)}</div></>}
    </section>
    <section className="records-form-card" id="workout-form"><div className="form-section-head"><span>+</span><div><h2>{editingId ? t("training.editTitle") : t("workout.createTitle")}</h2><p>{t("workout.createBody")}</p></div></div><button type="button" className="secondary-button ai-plan-button" onClick={() => void generateWorkout()} disabled={generating || library.length === 0}>{generating ? <LoaderCircle className="spin" size={14}/> : <Activity size={14}/>} {t("workout.generate")}</button><form onSubmit={save} className="record-form"><label>{t("workout.name")}<input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("workout.nameHint")}/></label><label>{t("workout.date")}<input type="date" value={date} onChange={(e) => setDate(e.target.value)}/></label><datalist id="exercise-library">{library.map((exercise) => <option key={exercise.id} value={exercise.name}>{exercise.muscle_groups.join(" · ")}</option>)}</datalist><div className="exercise-drafts">{rows.map((row, index) => { const match = library.find((exercise) => exercise.id === row.exercise_id); return <div className="exercise-draft" key={index}><div className="draft-top"><b>{t("workout.exercise")} {index + 1}</b>{rows.length > 1 && <button type="button" className="text-icon" onClick={() => setRows((current) => current.filter((_, i) => i !== index))} aria-label={t("common.delete")}><Trash2 size={14}/></button>}</div><label>{t("workout.exerciseName")}<input required list="exercise-library" maxLength={120} value={row.exercise_name} onChange={(e) => changeRow(index, "exercise_name", e.target.value)}/></label>{alternatives(library, row.exercise_id, row.exercise_name).length > 0 && <label>{t("training.replace")}<select value="" onChange={(e) => { const next = library.find((exercise) => exercise.id === e.target.value); if (next) setRows((current) => current.map((item, i) => i === index ? { ...item, exercise_id: next.id, exercise_name: next.name, technique: next.description ?? "" } : item)); }}><option value="">—</option>{alternatives(library, row.exercise_id, row.exercise_name).map((exercise) => <option key={exercise.id} value={exercise.id}>{exercise.name}</option>)}</select></label>}{match && <p className="exercise-hint">{match.description} · {match.muscle_groups.join(" / ")}</p>}<div className="form-grid"><label>{t("workout.sets")}<input required type="number" min="1" max="20" value={row.target_sets} onChange={(e) => changeRow(index, "target_sets", e.target.value)}/></label><label>{t("workout.reps")}<input required value={row.target_reps} onChange={(e) => changeRow(index, "target_reps", e.target.value)} placeholder="8–12"/></label></div><label>{t("workout.restSeconds")}<input type="number" min="0" max="900" value={row.rest_seconds} onChange={(e) => changeRow(index, "rest_seconds", e.target.value)}/></label><label>{t("training.superset")}<select value={row.superset_group} onChange={(e) => changeRow(index, "superset_group", e.target.value)}><option value="">—</option><option value="1">A</option><option value="2">B</option><option value="3">C</option></select></label></div>; })}</div><button className="secondary-button" type="button" onClick={() => setRows((current) => [...current, { ...emptyRow }])}><Plus size={15}/>{t("workout.addExercise")}</button>{error && <p className="form-error">{error}</p>}<button className="auth-submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16}/> : t("workout.save")}<Activity size={16}/></button>{editingId && <button type="button" className="secondary-button" onClick={resetForm}>{t("common.cancel")}</button>}</form></section>
  </div>}<DeleteConfirmDialog open={deleteWorkoutId !== null} message={t("workout.confirmDelete")} cancelLabel={t("common.cancel")} confirmLabel={t("common.delete")} onCancel={() => setDeleteWorkoutId(null)} onConfirm={() => { const id = deleteWorkoutId; setDeleteWorkoutId(null); if (id) void remove(id); }}/></>;
}

function ActiveSession({ session, workout, history, logSet, removeSet, finish, busy, t }: { session: Session; workout: Workout; history: SessionHistory[]; logSet: (exercise: Exercise, reps: number, weight: number | null, effortRating: number | null) => Promise<boolean>; removeSet: (id: string) => Promise<void>; finish: () => Promise<void>; busy: boolean; t: (key: string) => string }) {
  const [reps, setReps] = useState<Record<string, string>>({}); const [weights, setWeights] = useState<Record<string, string>>({}); const [efforts, setEfforts] = useState<Record<string, string>>({});
  const [savingExercise, setSavingExercise] = useState<string | null>(null);
  const [restUntil, setRestUntil] = useState<number | null>(null); const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!restUntil) return; const timer = window.setInterval(() => setNow(Date.now()), 250); return () => window.clearInterval(timer); }, [restUntil]);
  const restLeft = restUntil ? Math.max(0, Math.ceil((restUntil - now) / 1000)) : 0;
  const exercises = [...(workout.workout_exercises ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  return <section className="active-session-card"><header><div><div className="feature-label"><Activity size={14}/>{t("workout.inProgress")}</div><h2>{workout.title}</h2><p>{t("workout.startedAt")} {new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(session.started_at))}</p></div><button className="auth-submit" disabled={busy} onClick={() => void finish()}><CheckCircle2 size={15}/>{t("workout.finish")}</button></header>
    {restLeft > 0 && <div className="rest-timer"><TimerReset size={17}/><span>{t("workout.restTimer")}</span><strong>{Math.floor(restLeft / 60)}:{String(restLeft % 60).padStart(2, "0")}</strong><button type="button" onClick={() => setRestUntil((current) => current && current - 15000)}>{t("training.restSub")}</button><button type="button" onClick={() => setRestUntil((current) => current && current + 15000)}>{t("training.restAdd")}</button><button onClick={() => setRestUntil(null)}>{t("workout.skipRest")}</button></div>}
    <div className="session-exercises">{exercises.map((exercise) => {
      const completed = session.workout_sets.filter((set) => set.workout_exercise_id === exercise.id);
      // Latest session that trained this exercise, in any saved workout.
      const sameExercise = (set: LoggedSet) => setExerciseName(set)?.toLowerCase() === exercise.exercise_name.toLowerCase();
      const previousSets = [...(history.find((item) => item.workout_sets.some(sameExercise))?.workout_sets.filter(sameExercise) ?? [])].sort((a, b) => a.set_number - b.set_number);
      const advice = suggestWeight(exercise.exercise_name, exercise.target_reps, history);
      const suggestedWeight = advice?.weight ?? null;
      const repsValue = reps[exercise.id] ?? String(Number.parseInt(exercise.target_reps, 10) || 8);
      const lastWeight = suggestedWeight ?? previousSets.at(-1)?.weight_kg;
      const weightValue = weights[exercise.id] ?? (lastWeight == null ? "" : String(lastWeight));
      return <article className="session-exercise" key={exercise.id}><div><strong>{exercise.superset_group ? <em className="superset-tag">{t("training.superset")} {"ABC"[exercise.superset_group - 1]}</em> : null}{exercise.exercise_name}</strong><span>{completed.length}/{exercise.target_sets} {t("workout.sets")} · {exercise.target_reps} {t("workout.reps")}</span></div>{previousSets.length > 0 && <p className="previous-performance">{t("workout.previousPerformance")}: {previousSets.map((set) => `${set.reps ?? "—"} × ${set.weight_kg ?? "—"} kg`).join(" · ")}</p>}{suggestedWeight !== null && <p className="overload-hint">{t(`ai.weight.${advice!.reason}`)}: <b>{suggestedWeight} kg</b></p>}<ExerciseHelp name={exercise.exercise_name} t={t}/><div className="session-controls"><label>{t("workout.reps")}<input type="number" min="0" max="100" value={repsValue} onChange={(event) => setReps((current) => ({ ...current, [exercise.id]: event.target.value }))}/></label><label>{t("workout.weightKg")}<input type="number" min="0" max="1000" step="0.5" value={weightValue} onChange={(event) => setWeights((current) => ({ ...current, [exercise.id]: event.target.value }))}/></label><label>{t("workout.effort")}<select value={efforts[exercise.id] ?? ""} onChange={(event) => setEfforts((current) => ({ ...current, [exercise.id]: event.target.value }))}><option value="">—</option>{Array.from({ length: 10 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}/10{index >= 5 ? ` · RIR ${9 - index}` : ""}</option>)}</select></label><button className="secondary-button" disabled={completed.length >= exercise.target_sets || busy || savingExercise === exercise.id} onClick={async () => { setSavingExercise(exercise.id); try { if (await logSet(exercise, Number(repsValue), weightValue ? Number(weightValue) : null, efforts[exercise.id] ? Number(efforts[exercise.id]) : null)) { const rest = restAfter(exercises, exercise.id); setRestUntil(rest ? Date.now() + rest * 1000 : null); } } finally { setSavingExercise(null); } }}>{savingExercise === exercise.id ? <LoaderCircle className="spin" size={14}/> : t("workout.logSet")} {completed.length + 1}</button></div>{completed.length > 0 && <div className="set-history">{completed.map((set) => <span key={set.id}>#{set.set_number} · {set.reps ?? "—"} {t("workout.reps")} · {set.weight_kg ?? "—"} kg<button type="button" className="set-remove" onClick={() => void removeSet(set.id)} aria-label={`${t("common.delete")} #${set.set_number}`}>×</button></span>)}</div>}</article>;
    })}</div>
  </section>;
}
