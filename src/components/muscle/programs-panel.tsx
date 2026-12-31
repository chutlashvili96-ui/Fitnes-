"use client";

/* eslint-disable @next/next/no-img-element -- small local covers */
import { useCallback, useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { programs, programWeek, type Program } from "@/lib/programs";
import { findExercise, type EngineProfile, type EngineSession } from "@/lib/coach-engine";
import { localDateString } from "@/lib/local-date";

export function ProgramsPanel({ sessions, onStarted, t }: { sessions: EngineSession[]; onStarted: () => Promise<void> | void; t: (key: string) => string }) {
  const [profile, setProfile] = useState<EngineProfile>({});
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState<Program["id"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const [profileResponse, programResponse] = await Promise.all([fetch("/api/profile"), fetch("/api/programs")]);
      if (profileResponse.ok) setProfile((await profileResponse.json()).profile);
      if (programResponse.ok) setActive((await programResponse.json()).active?.goal ?? null);
    } catch { setError(t("program.error")); }
  }, [t]);
  useEffect(() => { void load(); }, [load]);

  const selected = programs.find((program) => program.id === open);
  const week = selected ? programWeek(selected, sessions, profile) : [];

  async function start() {
    if (!selected) return;
    setBusy(true); setError("");
    try {
      const workouts = week.map((entry) => {
        const date = new Date(); date.setDate(date.getDate() + entry.offset);
        return { title: `${t(`program.${selected.id}`)} · ${t(`ai.day.${entry.day}`)}`, scheduled_for: localDateString(date), exercises: entry.items.map((item) => ({ exercise_name: item.name, target_sets: item.sets, target_reps: item.reps, rest_seconds: item.rest, technique: t(`cue.${findExercise(item.slug)?.pattern ?? "press"}`) })) };
      });
      const response = await fetch("/api/programs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ program: selected.id, workouts }) });
      if (!response.ok) throw new Error();
      setActive(selected.id); setOpen(null); await onStarted(); window.dispatchEvent(new Event("formai:data-change"));
    } catch { setError(t("program.error")); }
    finally { setBusy(false); }
  }
  async function stop() {
    setBusy(true); setError("");
    try { const response = await fetch("/api/programs", { method: "DELETE" }); if (!response.ok) throw new Error(); setActive(null); }
    catch { setError(t("program.error")); }
    finally { setBusy(false); }
  }

  return <section className="programs-panel">
    <h2>{t("program.title")}</h2><p>{t("program.body")}</p>
    <div className="program-cards">{programs.map((program) => <button type="button" key={program.id} className={`program-card ${open === program.id ? "on" : ""}`} aria-expanded={open === program.id} onClick={() => setOpen(open === program.id ? null : program.id)}>
      <img src={`/programs/${program.image}.jpg`} alt=""/>
      <span><b>{t(`program.${program.id}`)}</b><small>{program.days.length} × {t("program.perWeek")}{active === program.id ? ` · ${t("program.active")}` : ""}</small></span>
    </button>)}</div>
    {selected && <div className="program-detail">
      {week.map((entry, index) => <div key={index}><b>{t("program.day")} {index + 1} · {t(`ai.day.${entry.day}`)}</b><p>{entry.items.map((item) => `${item.name} ${item.sets}×${item.reps}`).join(" · ")}</p></div>)}
      <button type="button" className="start-button" disabled={busy || week.length === 0} onClick={() => void start()}>{busy ? <LoaderCircle className="spin" size={16}/> : null}{t(active === selected.id ? "program.nextWeek" : "program.start")}</button>
      {active === selected.id && <button type="button" className="secondary-button" disabled={busy} onClick={() => void stop()}>{t("program.stop")}</button>}
    </div>}
    {error && <p className="form-error">{error}</p>}
  </section>;
}
