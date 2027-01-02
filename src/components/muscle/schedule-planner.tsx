"use client";

import { useEffect, useState } from "react";
import { CalendarCheck, LoaderCircle } from "lucide-react";
import { findExercise, type EngineProfile, type EngineSession } from "@/lib/coach-engine";
import { planSchedule, spreadWeekdays, weekdayOf } from "@/lib/week-planner";
import { localDateString } from "@/lib/local-date";

export type PlanRequest = { days_per_week: number; weekdays: number[]; weeks: number };

// 2024-01-01 was a Monday.
export const weekdayName = (day: number, locale: string, width: "short" | "narrow" = "short") => new Intl.DateTimeFormat(locale, { weekday: width }).format(new Date(2024, 0, 1 + day));

/** Pick days and length, check the preview, put it on the calendar. */
export function SchedulePlanner({ request, onSaved, t, locale }: { request?: PlanRequest; onSaved?: () => void | Promise<void>; t: (key: string) => string; locale: string }) {
  const [source, setSource] = useState<{ sessions: EngineSession[]; profile: EngineProfile; trainedToday: boolean } | null>(null);
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [weeks, setWeeks] = useState(1);
  const [seed, setSeed] = useState(0);
  const [replace, setReplace] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [sessionResponse, profileResponse] = await Promise.all([fetch("/api/workout-sessions"), fetch("/api/profile")]);
        if (!sessionResponse.ok) throw new Error();
        const sessions = (await sessionResponse.json() as { sessions: (EngineSession & { completed_at?: string | null })[] }).sessions;
        const profile = profileResponse.ok ? (await profileResponse.json() as { profile: EngineProfile }).profile : {};
        if (!active) return;
        const today = new Date();
        const trainedToday = sessions.some((session) => session.workout_sets.length > 0 && new Date(session.started_at).toDateString() === today.toDateString());
        setSource({ sessions, profile, trainedToday });
        const first = weekdayOf(today) + (trainedToday ? 1 : 0);
        const asked = [...new Set(request?.weekdays ?? [])].filter((day) => day >= 0 && day <= 6).sort((a, b) => a - b);
        setWeekdays(asked.length ? asked : spreadWeekdays(request?.days_per_week || profile.training_days || 3, first % 7));
        setWeeks(Math.min(4, Math.max(1, request?.weeks || 1)));
      } catch { if (active) setError(t("cal.error")); }
    })();
    return () => { active = false; };
  }, [request, t]);

  if (!source) return error ? <p className="form-error">{error}</p> : <div className="record-empty"><LoaderCircle className="spin" size={19}/>{t("common.loading")}</div>;

  const start = new Date();
  if (source.trainedToday) start.setDate(start.getDate() + 1);
  const schedule = planSchedule({ weekdays, weeks, start, sessions: source.sessions, profile: source.profile, seed });
  const change = (update: () => void) => { setSaved(false); setError(""); update(); };
  const label = (date: string) => new Intl.DateTimeFormat(locale, { weekday: "long", month: "short", day: "numeric" }).format(new Date(`${date}T12:00:00`));

  async function save() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/schedule", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        from: localDateString(), replace,
        workouts: schedule.map((session) => ({ title: t(`ai.day.${session.kind}`), scheduled_for: session.date, exercises: session.items.map((item) => ({ exercise_name: item.name, target_sets: item.sets, target_reps: item.reps, rest_seconds: item.rest, technique: t(`cue.${findExercise(item.slug)?.pattern ?? "press"}`) })) })),
      }) });
      if (!response.ok) throw new Error();
      setSaved(true); window.dispatchEvent(new Event("formai:data-change")); await onSaved?.();
    } catch { setError(t("cal.error")); }
    finally { setBusy(false); }
  }

  return <div className="schedule-planner">
    <span className="plan-kicker">{t("cal.days")}</span>
    <div className="weekday-picker" role="group" aria-label={t("cal.days")}>{[0, 1, 2, 3, 4, 5, 6].map((day) => <button type="button" key={day} className={weekdays.includes(day) ? "on" : ""} aria-pressed={weekdays.includes(day)} onClick={() => change(() => setWeekdays((current) => current.includes(day) ? current.filter((value) => value !== day) : [...current, day].sort((a, b) => a - b)))}>{weekdayName(day, locale)}</button>)}</div>
    <div className="segmented" role="group" aria-label={t("cal.length")}>{[1, 2, 4].map((value) => <button type="button" key={value} className={weeks === value ? "on" : ""} aria-pressed={weeks === value} onClick={() => change(() => setWeeks(value))}>{value} {t("cal.week")}</button>)}</div>
    {weekdays.length === 7 && <p className="plan-note">{t("cal.sevenDays")}</p>}
    {schedule.length === 0 ? <p className="plan-note">{t("cal.pickDays")}</p> : <>
      <ul className="schedule-preview">{schedule.filter((_, index) => index < weekdays.length).map((session) => <li key={session.date}><details><summary><span>{label(session.date)}</span><b>{t(`ai.day.${session.kind}`)}</b></summary><ol>{session.items.map((item) => <li key={item.slug}>{item.name} <small>{item.sets} × {item.reps}</small></li>)}</ol></details></li>)}</ul>
      {weeks > 1 && <p className="fineprint">{t("cal.repeats").replace("{n}", String(schedule.length))}</p>}
      <label className="schedule-replace"><input type="checkbox" checked={replace} onChange={(event) => setReplace(event.target.checked)}/>{t("cal.replace")}</label>
      <button type="button" className="start-button" disabled={busy || saved} onClick={() => void save()}>{busy ? <LoaderCircle className="spin" size={18}/> : <CalendarCheck size={18}/>}{saved ? t("cal.added") : `${t("cal.add")} (${schedule.length})`}</button>
      <button type="button" className="text-link" onClick={() => change(() => setSeed((value) => value + 1))}>{t("ai.regenerate")}</button>
    </>}
    {error && <p className="form-error">{error}</p>}
  </div>;
}
