"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Activity, CalendarDays, Dumbbell, LoaderCircle, Plus, Trash2 } from "lucide-react";

type Exercise = { id: string; exercise_name: string; target_sets: number; target_reps: string; rest_seconds: number; technique: string | null; sort_order: number };
type Workout = { id: string; title: string; scheduled_for: string | null; notes: string | null; workout_exercises: Exercise[] };
type ExerciseDraft = { exercise_name: string; target_sets: string; target_reps: string; rest_seconds: string; technique: string };

export function WorkoutSection({ t }: { t: (key: string) => string }) {
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [rows, setRows] = useState<ExerciseDraft[]>([{ exercise_name: "", target_sets: "3", target_reps: "8–12", rest_seconds: "90", technique: "" }]);
  const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const response = await fetch("/api/workouts"); const data = await response.json(); if (!response.ok) throw new Error(data.error); setWorkouts(data.workouts); }
    catch { setError(t("workout.loadError")); }
    finally { setLoading(false); }
  }, [t]);
  useEffect(() => { void load(); }, [load]);

  function changeRow(index: number, key: keyof ExerciseDraft, value: string) {
    setRows((current) => current.map((row, i) => i === index ? { ...row, [key]: value } : row));
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/workouts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        title, scheduled_for: date || null, exercises: rows.map((row) => ({ ...row, target_sets: Number(row.target_sets), rest_seconds: Number(row.rest_seconds) })),
      }) });
      if (!response.ok) throw new Error((await response.json()).error);
      setTitle(""); setRows([{ exercise_name: "", target_sets: "3", target_reps: "8–12", rest_seconds: "90", technique: "" }]);
      await load();
    } catch { setError(t("workout.saveError")); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!window.confirm(t("workout.confirmDelete"))) return;
    try { const response = await fetch(`/api/workouts?id=${encodeURIComponent(id)}`, { method: "DELETE" }); if (!response.ok) throw new Error(); await load(); }
    catch { setError(t("workout.deleteError")); }
  }

  return <div className="records-layout">
    <section className="records-main"><div className="records-heading"><div><div className="feature-label"><Dumbbell size={15}/>{t("workout.label")}</div><h2>{t("workout.listTitle")}</h2><p>{t("workout.listBody")}</p></div></div>
      {loading ? <div className="record-empty"><LoaderCircle className="spin" size={19}/>{t("common.loading")}</div> : workouts.length === 0 ? <div className="record-empty"><div className="empty-symbol"><CalendarDays size={19}/></div><strong>{t("workout.emptyTitle")}</strong><p>{t("workout.emptyBody")}</p></div> : <div className="record-list">{workouts.map((workout) => <article className="record-card" key={workout.id}><div className="record-card-head"><div><span className="record-date">{workout.scheduled_for ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(`${workout.scheduled_for}T12:00:00`)) : t("workout.noDate")}</span><h3>{workout.title}</h3></div><button className="record-delete" onClick={() => void remove(workout.id)} aria-label={t("common.delete")}><Trash2 size={15}/></button></div><div className="exercise-list">{(workout.workout_exercises ?? []).sort((a,b) => a.sort_order-b.sort_order).map((exercise) => <div key={exercise.id} className="exercise-line"><Dumbbell size={14}/><span><b>{exercise.exercise_name}</b><small>{exercise.target_sets} × {exercise.target_reps} · {exercise.rest_seconds}s {t("workout.rest")}</small></span></div>)}</div>{workout.notes && <p className="record-notes">{workout.notes}</p>}</article>)}</div>}
    </section>
    <section className="records-form-card"><div className="form-section-head"><span>+</span><div><h2>{t("workout.createTitle")}</h2><p>{t("workout.createBody")}</p></div></div><form onSubmit={save} className="record-form"><label>{t("workout.name")}<input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("workout.nameHint")}/></label><label>{t("workout.date")}<input type="date" value={date} onChange={(e) => setDate(e.target.value)}/></label><div className="exercise-drafts">{rows.map((row, index) => <div className="exercise-draft" key={index}><div className="draft-top"><b>{t("workout.exercise")} {index + 1}</b>{rows.length > 1 && <button type="button" className="text-icon" onClick={() => setRows((current) => current.filter((_, i) => i !== index))} aria-label={t("common.delete")}><Trash2 size={14}/></button>}</div><label>{t("workout.exerciseName")}<input required maxLength={120} value={row.exercise_name} onChange={(e) => changeRow(index, "exercise_name", e.target.value)}/></label><div className="form-grid"><label>{t("workout.sets")}<input required type="number" min="1" max="20" value={row.target_sets} onChange={(e) => changeRow(index, "target_sets", e.target.value)}/></label><label>{t("workout.reps")}<input required value={row.target_reps} onChange={(e) => changeRow(index, "target_reps", e.target.value)} placeholder="8–12"/></label></div><label>{t("workout.restSeconds")}<input type="number" min="0" max="900" value={row.rest_seconds} onChange={(e) => changeRow(index, "rest_seconds", e.target.value)}/></label></div>)}</div><button className="secondary-button" type="button" onClick={() => setRows((current) => [...current, { exercise_name: "", target_sets: "3", target_reps: "8–12", rest_seconds: "90", technique: "" }])}><Plus size={15}/>{t("workout.addExercise")}</button>{error && <p className="form-error">{error}</p>}<button className="auth-submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16}/> : t("workout.save")}<Activity size={16}/></button></form></section>
  </div>;
}
