"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { LoaderCircle, Plus, Trash2, Utensils } from "lucide-react";

type MealItem = { id: string; food_name: string; quantity_g: number; calories: number; protein_g: number; carbs_g: number; fat_g: number; is_estimate: boolean };
type Meal = { id: string; name: string; eaten_at: string; meal_items: MealItem[] };
type Totals = { calories: number; protein_g: number; carbs_g: number; fat_g: number };
type Targets = { calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null };

export function NutritionSection({ t, targets }: { t: (key: string) => string; targets: Targets | null }) {
  const [meals, setMeals] = useState<Meal[]>([]); const [totals, setTotals] = useState<Totals>({ calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
  const [name, setName] = useState(""); const [food, setFood] = useState(""); const [grams, setGrams] = useState("100");
  const [calories, setCalories] = useState(""); const [protein, setProtein] = useState(""); const [carbs, setCarbs] = useState(""); const [fat, setFat] = useState("");
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    try { const response = await fetch("/api/nutrition"); const data = await response.json(); if (!response.ok) throw new Error(); setMeals(data.meals); setTotals(data.totals); }
    catch { setError(t("nutrition.loadError")); }
    finally { setLoading(false); }
  }, [t]);
  useEffect(() => { void load(); }, [load]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/nutrition", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, food_name: food, quantity_g: grams, calories, protein_g: protein, carbs_g: carbs, fat_g: fat }) });
      if (!response.ok) throw new Error();
      setName(""); setFood(""); setGrams("100"); setCalories(""); setProtein(""); setCarbs(""); setFat(""); await load();
    } catch { setError(t("nutrition.saveError")); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!window.confirm(t("nutrition.confirmDelete"))) return;
    try { const response = await fetch(`/api/nutrition?id=${encodeURIComponent(id)}`, { method: "DELETE" }); if (!response.ok) throw new Error(); await load(); }
    catch { setError(t("nutrition.deleteError")); }
  }
  const progress = (value: number, target: number | null) => target ? `${Math.min(100, Math.round(value / target * 100))}%` : "0%";

  return <div className="records-layout"><section className="records-main"><div className="records-heading"><div><div className="feature-label"><Utensils size={15}/>{t("nutrition.label")}</div><h2>{t("nutrition.today")}</h2><p>{t("nutrition.manualHint")}</p></div></div>
    <div className="nutrition-target-grid">{([["calories", "kcal"], ["protein_g", "g"], ["carbs_g", "g"], ["fat_g", "g"]] as const).map(([key, unit]) => <article className="nutrition-target" key={key}><span>{t(`nutrition.${key}`)}</span><strong>{Math.round(totals[key])}<small> / {targets?.[key] ?? "—"} {unit}</small></strong><div className="target-track"><span style={{ width: progress(totals[key], targets?.[key] ?? null) }}/></div></article>)}</div>
    <div className="records-heading compact-heading"><div><h2>{t("nutrition.loggedMeals")}</h2></div></div>
    {loading ? <div className="record-empty"><LoaderCircle className="spin" size={19}/>{t("common.loading")}</div> : meals.length === 0 ? <div className="record-empty"><div className="empty-symbol"><Utensils size={19}/></div><strong>{t("nutrition.emptyTitle")}</strong><p>{t("nutrition.emptyBody")}</p></div> : <div className="record-list">{meals.map((meal) => <article className="record-card" key={meal.id}><div className="record-card-head"><div><span className="record-date">{new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(meal.eaten_at))}</span><h3>{meal.name}</h3></div><button className="record-delete" onClick={() => void remove(meal.id)} aria-label={t("common.delete")}><Trash2 size={15}/></button></div>{meal.meal_items.map((item) => <div className="meal-line" key={item.id}><div><b>{item.food_name}</b><span>{item.quantity_g} g · {item.is_estimate ? t("nutrition.estimateLabel") : ""}</span></div><strong>{item.calories} kcal</strong><small>P {item.protein_g} · C {item.carbs_g} · F {item.fat_g} g</small></div>)}</article>)}</div>}
  </section><section className="records-form-card"><div className="form-section-head"><span>+</span><div><h2>{t("nutrition.addMeal")}</h2><p>{t("nutrition.addMealBody")}</p></div></div><form onSubmit={save} className="record-form"><label>{t("nutrition.mealName")}<input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("nutrition.mealNameHint")}/></label><label>{t("nutrition.foodName")}<input required maxLength={160} value={food} onChange={(e) => setFood(e.target.value)} placeholder={t("nutrition.foodNameHint")}/></label><label>{t("nutrition.portionGrams")}<input required type="number" min="1" max="10000" value={grams} onChange={(e) => setGrams(e.target.value)}/></label><div className="form-grid"><label>{t("nutrition.calories")}<input required type="number" min="0" step="1" value={calories} onChange={(e) => setCalories(e.target.value)}/></label><label>{t("nutrition.protein")}<input required type="number" min="0" step="0.1" value={protein} onChange={(e) => setProtein(e.target.value)}/></label><label>{t("nutrition.carbs")}<input required type="number" min="0" step="0.1" value={carbs} onChange={(e) => setCarbs(e.target.value)}/></label><label>{t("nutrition.fat")}<input required type="number" min="0" step="0.1" value={fat} onChange={(e) => setFat(e.target.value)}/></label></div><p className="estimate-note">{t("nutrition.manualEstimate")}</p>{error && <p className="form-error">{error}</p>}<button className="auth-submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16}/> : t("nutrition.saveMeal")}<Plus size={16}/></button></form></section></div>;
}
