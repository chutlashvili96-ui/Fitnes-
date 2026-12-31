"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Droplets } from "lucide-react";
import { localDateString, localDayBounds } from "@/lib/local-date";

type Targets = { calories: number | null; protein_g: number | null; carbs_g?: number | null; fat_g?: number | null } | null;
type Totals = { calories: number; protein_g: number; carbs_g: number; fat_g: number };

export function TodayStats({ targets, weightKg, t, locale, onNavigate }: { targets: Targets; weightKg: number | null; t: (key: string) => string; locale: string; onNavigate: (section: "Nutrition" | "Profile") => void }) {
  const [totals, setTotals] = useState<Totals | null>(null);
  const [water, setWater] = useState<{ total_ml: number; entries: { id: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const bounds = localDayBounds();
    try {
      const [food, drink] = await Promise.all([
        fetch(`/api/nutrition?date=${bounds.date}&from=${encodeURIComponent(bounds.from)}&to=${encodeURIComponent(bounds.to)}`),
        fetch(`/api/water?date=${localDateString()}`),
      ]);
      if (food.ok) setTotals((await food.json()).totals);
      if (drink.ok) setWater(await drink.json());
      setFailed(!food.ok || !drink.ok);
    } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function changeWater(request: () => Promise<Response>) {
    setBusy(true);
    try { const response = await request(); if (!response.ok) setFailed(true); else await load(); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }
  const add = (amount: number) => changeWater(() => fetch("/api/water", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ amount_ml: amount, logged_on: localDateString() }) }));

  const eaten = totals ? Math.round(totals.calories) : null;
  const target = targets?.calories ?? null;
  const share = eaten !== null && target ? Math.min(1, eaten / target) : 0;
  // There is no saved water goal: 35 ml per kg is a common rough guide, shown as an estimate.
  const waterGoal = weightKg ? Math.round((weightKg * 35) / 100) * 100 : 2000;
  const drunk = water?.total_ml ?? null;
  const number = (value: number | null) => value === null ? "—" : value.toLocaleString(locale);

  return <section className="today-stats">
    <article className="stat-card calories-card">
      <div className="stat-ring" style={{ background: `conic-gradient(#e6b968 ${share * 360}deg, #232938 0deg)` }}><div><strong>{number(eaten)}</strong><span>{t("stats.eaten")}</span></div></div>
      <div className="stat-copy">
        {target
          ? <><span>{t(eaten !== null && eaten > target ? "stats.over" : "stats.left")}</span><strong>{number(eaten === null ? null : Math.abs(target - eaten))} <small>kcal</small></strong><span>{t("stats.target")} {number(target)}</span></>
          : <><span>{t("home.setTarget")}</span><button type="button" className="text-link" onClick={() => onNavigate("Profile")}>{t("nav.profile")} <ArrowRight size={14}/></button></>}
        <button type="button" className="text-link" onClick={() => onNavigate("Nutrition")}>{t("stats.addMeal")} <ArrowRight size={14}/></button>
      </div>
    </article>
    <article className="stat-card macro-card">{(["protein_g", "carbs_g", "fat_g"] as const).map((key) => {
      const value = totals ? Math.round(totals[key]) : null, goal = targets?.[key] ?? null;
      return <div key={key} className="macro-line"><p><span>{t(`stats.${key}`)}</span><b>{number(value)}{goal ? ` / ${number(goal)}` : ""} g</b></p><i><em style={{ width: `${value !== null && goal ? Math.min(100, (value / goal) * 100) : 0}%` }}/></i>{goal && value !== null && <small>{value > goal ? t("stats.over") : t("stats.left")} {number(Math.abs(goal - value))} g</small>}</div>;
    })}</article>
    <article className="stat-card water-card">
      <p><Droplets size={18}/><span>{t("stats.water")}</span><b>{number(drunk)} / {number(waterGoal)} ml</b></p>
      <i><em style={{ width: `${drunk === null ? 0 : Math.min(100, (drunk / waterGoal) * 100)}%` }}/></i>
      <small>{drunk !== null && drunk >= waterGoal ? t("stats.waterDone") : `${t("stats.left")} ${number(drunk === null ? null : waterGoal - drunk)} ml`} · {t("stats.waterGuide")}</small>
      <div className="water-actions">
        <button type="button" className="secondary-button" disabled={busy} onClick={() => void add(250)}>+250 ml</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => void add(500)}>+500 ml</button>
        <button type="button" className="secondary-button" disabled={busy || !water?.entries.length} onClick={() => void changeWater(() => fetch(`/api/water?id=${water!.entries[0]!.id}`, { method: "DELETE" }))}>{t("stats.undo")}</button>
      </div>
    </article>
    {failed && <p className="form-error">{t("ai.loadFailed")}</p>}
  </section>;
}
