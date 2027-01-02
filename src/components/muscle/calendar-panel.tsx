"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Play, Trash2 } from "lucide-react";
import { SchedulePlanner, weekdayName } from "./schedule-planner";
import { localDateString } from "@/lib/local-date";
import { weekdayOf } from "@/lib/week-planner";

type Workout = { id: string; title: string; scheduled_for: string | null; workout_exercises: { id: string; exercise_name: string; target_sets: number; target_reps: string; sort_order: number }[] };

export function CalendarPanel({ workouts, doneIds, busy, onStart, onDelete, onSaved, t, locale }: { workouts: Workout[]; doneIds: Set<string>; busy: boolean; onStart: (id: string) => void; onDelete: (id: string) => void; onSaved: () => Promise<void> | void; t: (key: string) => string; locale: string }) {
  const today = localDateString();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selected, setSelected] = useState(today);
  const lead = weekdayOf(month);
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const dates = Array.from({ length }, (_, index) => localDateString(new Date(month.getFullYear(), month.getMonth(), index + 1)));
  const on = (date: string) => workouts.filter((workout) => workout.scheduled_for === date);
  const shift = (step: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + step, 1));
  const chosen = on(selected);

  return <div className="calendar-panel">
    <section className="calendar-card">
      <header><button type="button" onClick={() => shift(-1)} aria-label={t("cal.prev")}><ChevronLeft size={18}/></button><h2>{new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(month)}</h2><button type="button" onClick={() => shift(1)} aria-label={t("cal.next")}><ChevronRight size={18}/></button></header>
      <div className="calendar-grid">
        {[0, 1, 2, 3, 4, 5, 6].map((day) => <span key={day} className="calendar-weekday">{weekdayName(day, locale, "narrow")}</span>)}
        {Array.from({ length: lead }, (_, index) => <span key={`lead${index}`}/>)}
        {dates.map((date, index) => { const planned = on(date); const done = planned.length > 0 && planned.every((workout) => doneIds.has(workout.id)); return <button type="button" key={date} className={`${planned.length ? "planned" : ""} ${done ? "done" : ""} ${date === today ? "today" : ""} ${date === selected ? "on" : ""}`} aria-pressed={date === selected} aria-label={`${date}${planned.length ? `: ${planned.map((workout) => workout.title).join(", ")}` : ""}`} onClick={() => setSelected(date)}>{index + 1}<i/></button>; })}
      </div>
      <div className="calendar-day" aria-live="polite">
        <span className="plan-kicker">{new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric" }).format(new Date(`${selected}T12:00:00`))}</span>
        {chosen.length === 0 ? <p>{t("cal.empty")}</p> : chosen.map((workout) => <article key={workout.id}>
          <div><h3>{workout.title}</h3>{doneIds.has(workout.id) ? <em>{t("cal.done")}</em> : null}</div>
          <ol>{[...workout.workout_exercises].sort((a, b) => a.sort_order - b.sort_order).map((exercise) => <li key={exercise.id}>{exercise.exercise_name} <small>{exercise.target_sets} × {exercise.target_reps}</small></li>)}</ol>
          <div className="calendar-actions"><button type="button" className="start-button" disabled={busy} onClick={() => onStart(workout.id)}><Play size={16}/>{t("ai.start")}</button><button type="button" className="secondary-button" onClick={() => onDelete(workout.id)} aria-label={t("common.delete")}><Trash2 size={16}/></button></div>
        </article>)}
      </div>
    </section>
    <section className="calendar-card"><h2>{t("cal.planTitle")}</h2><p>{t("cal.planBody")}</p><SchedulePlanner t={t} locale={locale} onSaved={onSaved}/></section>
  </div>;
}
