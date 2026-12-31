"use client";

/* eslint-disable @next/next/no-img-element -- small local illustrations */
import { RefreshCw } from "lucide-react";
import { findExercise, type PlanItem } from "@/lib/coach-engine";

export function ExerciseHelp({ name, t }: { name: string; t: (key: string) => string }) {
  const exercise = findExercise(name);
  if (!exercise) return null;
  return <details className="exercise-help">
    <summary>{t("ai.details")}</summary>
    {exercise.images > 0 && <div className="exercise-shots">{Array.from({ length: exercise.images }, (_, index) => <img key={index} src={`/exercises/${exercise.slug}/${index}.jpg`} alt={`${exercise.name} ${index + 1}`} loading="lazy"/>)}</div>}
    <p>{t(`cue.${exercise.pattern}`)}</p>
    <p className="exercise-meta">{t("ai.targets")}: {[...exercise.primary, ...exercise.secondary].map((region) => t(`muscle.${region}`)).join(", ")} · {t(`ai.level.${exercise.level}`)}</p>
    <ol lang="en">{exercise.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>
  </details>;
}

export function PlanList({ items, onReplace, t }: { items: PlanItem[]; onReplace: (index: number) => void; t: (key: string) => string }) {
  return <ol className="plan-list">{items.map((item, index) => {
    const exercise = findExercise(item.slug);
    return <li key={item.slug}>
      <div className="plan-row">
        {exercise && exercise.images > 0 ? <img src={`/exercises/${item.slug}/0.jpg`} alt="" loading="lazy"/> : <span/>}
        <div>
          <strong>{item.name}</strong>
          <span>{item.sets} {t("ai.sets")} × {item.reps} · {t("ai.rest")} {item.rest}{t("ai.sec")}</span>
          <em>{item.advice ? `${item.advice.weight} kg · ${t(`ai.weight.${item.advice.reason}`)} (${t("ai.last")}: ${item.advice.last})` : exercise?.equipment === "bodyweight" ? t("ai.bodyweight") : t("ai.startLight")}</em>
        </div>
        <button type="button" className="plan-swap" onClick={() => onReplace(index)} aria-label={`${t("ai.replace")}: ${item.name}`} title={t("ai.replace")}><RefreshCw size={16}/></button>
      </div>
      <ExerciseHelp name={item.name} t={t}/>
    </li>;
  })}</ol>;
}
