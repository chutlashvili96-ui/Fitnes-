"use client";

import { CSSProperties, FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Pencil, Plus, Search, Sparkles, Trash2, Utensils } from "lucide-react";
import { FilePicker } from "@/components/file-picker";
import { DeleteConfirmDialog } from "@/components/dashboard/delete-confirm-dialog";
import { localDayBounds } from "@/lib/local-date";
import { shrinkImage } from "@/lib/shrink-image";

type MealItem = { id: string; food_name: string; quantity_g: number; calories: number; protein_g: number; carbs_g: number; fat_g: number; is_estimate: boolean; source?: string };
type Meal = { id: string; name: string; eaten_at: string; meal_items: MealItem[] };
type Totals = { calories: number; protein_g: number; carbs_g: number; fat_g: number };
type Targets = { calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null };
type DraftItem = { id?: string; key?: string; food_name: string; quantity_g: number; calories: number; protein_g: number; carbs_g: number; fat_g: number; is_estimate: boolean; source: "gemini_estimate" | "usda_fooddata_central" | "manual_estimate" };
type FoodResult = DraftItem & { estimate?: boolean; fdc_id: number; name: string; data_type: string; brand: string | null; serving_g: number | null; serving_unit: string | null };
type NutritionPeriod = "today" | "week" | "month";

export function NutritionSection({ t, targets }: { t: (key: string) => string; targets: Targets | null }) {
  const [meals, setMeals] = useState<Meal[]>([]); const [totals, setTotals] = useState<Totals>({ calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
  const [name, setName] = useState(""); const [food, setFood] = useState(""); const [grams, setGrams] = useState("100");
  const [calories, setCalories] = useState(""); const [protein, setProtein] = useState(""); const [carbs, setCarbs] = useState(""); const [fat, setFat] = useState("");
  const [mealText, setMealText] = useState(""); const [image, setImage] = useState<File | null>(null); const [draft, setDraft] = useState<DraftItem[]>([]); const [estimateNote, setEstimateNote] = useState("");
  const [search, setSearch] = useState(""); const [foodResults, setFoodResults] = useState<FoodResult[]>([]); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [analyzing, setAnalyzing] = useState(false); const [searching, setSearching] = useState(false); const [error, setError] = useState("");
  const [hasLoadedTotals, setHasLoadedTotals] = useState(false);
  const [period, setPeriod] = useState<NutritionPeriod>("today"); const [foodSearchDone, setFoodSearchDone] = useState(false);
  const [deleteMealId, setDeleteMealId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const mealForm = useRef<HTMLFormElement>(null);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const days = period === "month" ? 30 : period === "week" ? 7 : 1;
      const end = new Date(); end.setHours(0, 0, 0, 0);
      const start = new Date(end); start.setDate(start.getDate() - days + 1);
      const from = localDayBounds(start); const to = localDayBounds(end);
      const response = await fetch(`/api/nutrition?date=${to.date}&from=${encodeURIComponent(from.from)}&to=${encodeURIComponent(to.to)}`);
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      setMeals(data.meals); setTotals(days === 1 ? data.totals : Object.fromEntries(Object.entries(data.totals as Totals).map(([key, value]) => [key, Number(value) / days])) as Totals); setHasLoadedTotals(true);
    }
    catch { setError(t("nutrition.loadError")); }
    finally { setLoading(false); }
  }, [period, t]);
  useEffect(() => { void load(); }, [load]);

  async function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setAnalyzing(true); setError("");
    try {
      let body: { text?: string; image?: { mimeType: string; data: string } };
      if (image) {
        body = { image: await shrinkImage(image).catch(() => { throw new Error(t("nutrition.photoUnreadable")); }) };
      } else body = { text: mealText };
      const response = await fetch("/api/nutrition/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || t("nutrition.analyzeError"));
      setEditingId(null); setName(data.meal_name); setDraft(data.items.map(({ name: food_name, ...item }: Omit<DraftItem, "food_name" | "is_estimate" | "source"> & { name: string }) => ({ ...item, food_name, is_estimate: true, source: "gemini_estimate", key: crypto.randomUUID() })));
      setEstimateNote(data.estimate_note); setMealText(""); setImage(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("nutrition.analyzeError")); }
    finally { setAnalyzing(false); }
  }
  /** USDA first; without a key or a match (it only knows English names) the AI estimates 100 g instead. */
  async function searchFood(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSearching(true); setError("");
    try {
      const response = await fetch(`/api/nutrition/search?q=${encodeURIComponent(search)}`);
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) throw new Error(data.error || t("nutrition.searchError"));
      let foods: FoodResult[] = response.ok ? data.foods : [];
      if (!foods.length) {
        const estimate = await fetch("/api/nutrition/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: `100 g: ${search.trim()}` }) });
        const result = await estimate.json().catch(() => ({}));
        if (!estimate.ok) throw new Error(result.error || t("nutrition.searchError"));
        foods = result.items.map((item: { name: string; quantity_g: number; calories: number; protein_g: number; carbs_g: number; fat_g: number }, index: number) => ({ fdc_id: -index - 1, name: item.name, data_type: t("nutrition.aiEstimate"), brand: null, serving_g: item.quantity_g, calories: item.calories, protein_g: item.protein_g, carbs_g: item.carbs_g, fat_g: item.fat_g, estimate: true }));
      }
      setFoodResults(foods); setFoodSearchDone(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("nutrition.searchError")); }
    finally { setSearching(false); }
  }
  function selectFood(result: FoodResult) {
    setName((current) => current || result.name);
    setDraft((current) => [...current, { food_name: result.name, quantity_g: result.serving_g ?? 100, calories: result.calories, protein_g: result.protein_g, carbs_g: result.carbs_g, fat_g: result.fat_g, is_estimate: Boolean(result.estimate), source: result.estimate ? "gemini_estimate" : "usda_fooddata_central", key: crypto.randomUUID() }]);
    setFoodResults([]); setFoodSearchDone(false);
  }
  function addManualItem() {
    if (!food.trim()) return;
    setDraft((current) => [...current, { food_name: food.trim(), quantity_g: Number(grams), calories: Number(calories), protein_g: Number(protein), carbs_g: Number(carbs), fat_g: Number(fat), is_estimate: true, source: "manual_estimate", key: crypto.randomUUID() }]);
    setFood(""); setGrams("100"); setCalories(""); setProtein(""); setCarbs(""); setFat("");
  }
  function startEdit(meal: Meal) {
    setEditingId(meal.id); setName(meal.name); setFood(""); setEstimateNote(""); setError("");
    setDraft(meal.meal_items.map((item) => ({ id: item.id, key: item.id, food_name: item.food_name, quantity_g: Number(item.quantity_g), calories: Number(item.calories), protein_g: Number(item.protein_g), carbs_g: Number(item.carbs_g), fat_g: Number(item.fat_g), is_estimate: item.is_estimate, source: (item.source ?? "manual_estimate") as DraftItem["source"] })));
    requestAnimationFrame(() => mealForm.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  function cancelEdit() { setEditingId(null); setName(""); setDraft([]); setFood(""); setError(""); }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const items = [...draft];
      if (food.trim()) items.push({ food_name: food.trim(), quantity_g: Number(grams), calories: Number(calories), protein_g: Number(protein), carbs_g: Number(carbs), fat_g: Number(fat), is_estimate: true, source: "manual_estimate" });
      if (!items.length) throw new Error(t("nutrition.addAtLeastOne"));
      const response = await fetch("/api/nutrition", { method: editingId ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...(editingId ? { id: editingId } : {}), name: name || items[0].food_name, items }) });
      if (!response.ok) throw new Error((await response.json()).error || t("nutrition.saveError"));
      setEditingId(null); setName(""); setFood(""); setDraft([]); setEstimateNote(""); setMealText(""); await load(); window.dispatchEvent(new Event("formai:data-change"));
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("nutrition.saveError")); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    try { const response = await fetch(`/api/nutrition?id=${encodeURIComponent(id)}`, { method: "DELETE" }); if (!response.ok) throw new Error(); if (id === editingId) cancelEdit(); await load(); window.dispatchEvent(new Event("formai:data-change")); }
    catch { setError(t("nutrition.deleteError")); }
  }
  function changeDraft(index: number, key: keyof DraftItem, value: string) {
    setDraft((current) => current.map((item, i) => {
      if (i !== index) return item;
      if (key === "food_name") return { ...item, food_name: value };
      const numericValue = Number(value);
      if (key === "quantity_g" && (!Number.isFinite(numericValue) || numericValue <= 0)) return item;
      if (key !== "quantity_g") return { ...item, [key]: numericValue };
      const ratio = item.quantity_g > 0 ? numericValue / item.quantity_g : 0;
      const scale = (amount: number) => Math.round(amount * ratio * 10000) / 10000;
      return { ...item, quantity_g: numericValue, calories: scale(item.calories), protein_g: scale(item.protein_g), carbs_g: scale(item.carbs_g), fat_g: scale(item.fat_g) };
    }));
  }
  const progress = (value: number, target: number | null) => target ? `${Math.min(100, Math.round(value / target * 100))}%` : "0%";

  return <><div className="records-layout"><section className="records-main"><div className="records-heading"><div><div className="feature-label"><Utensils size={15}/>{t("nutrition.label")}</div><h2>{t("nutrition.today")}</h2><p>{t("nutrition.manualHint")}</p></div></div>
    <div className="nutrition-period" role="group" aria-label={t("nutrition.periodLabel")}>{(["today", "week", "month"] as const).map((key) => <button type="button" key={key} aria-pressed={period === key} className={period === key ? "selected" : ""} onClick={() => setPeriod(key)}>{t(`nutrition.period.${key}`)}</button>)}</div>
    {period !== "today" && <p className="nutrition-average-note">{t("nutrition.dailyAverage")}</p>}
    <section className="nutrition-overview" aria-label={t("nutrition.today")}>
      <article className="calorie-summary"><div className="calorie-summary-heading"><span className="feature-label"><Sparkles size={14}/>{t("nutrition.calories")}</span><span className="calorie-summary-period">{period === "today" ? t("app.today") : t(`nutrition.period.${period}`)}</span></div>
        <div className="calorie-summary-body"><div className="nutrition-calorie-ring" style={{ "--nutrition-ring": targets?.calories && hasLoadedTotals ? `${Math.min(100, totals.calories / targets.calories * 100)}%` : "0%" } as CSSProperties}><div><strong>{loading || !hasLoadedTotals ? "—" : Math.round(totals.calories).toLocaleString()}</strong><span>kcal</span></div></div>
          <div className="calorie-summary-copy"><div><span>{t("home.remaining")}</span><strong>{loading || !hasLoadedTotals || !targets?.calories ? "—" : Math.max(0, Math.round(targets.calories - totals.calories)).toLocaleString()} <small>kcal</small></strong></div><p>{targets?.calories ? `${Math.round(targets.calories).toLocaleString()} kcal ${t("home.goal").toLocaleLowerCase()}` : t("home.setTarget")}</p></div></div>
      </article>
      <div className="nutrition-macro-grid">{([ ["protein_g", "g", "lime"], ["carbs_g", "g", "blue"], ["fat_g", "g", "amber"] ] as const).map(([key, unit, color]) => <article className={`nutrition-macro-card ${color}`} key={key}><span>{t(`nutrition.${key}`)}</span><strong>{loading || !hasLoadedTotals ? "—" : Math.round(totals[key])}<small> / {targets?.[key] ?? "—"} {unit}</small></strong><div className="target-track"><span style={{ width: loading || !hasLoadedTotals ? "0%" : progress(totals[key], targets?.[key] ?? null) }}/></div></article>)}</div>
    </section>
    <div className="records-heading compact-heading"><div><h2>{t("nutrition.loggedMeals")}</h2></div></div>
    {loading ? <div className="record-empty"><LoaderCircle className="spin" size={19}/>{t("common.loading")}</div> : meals.length === 0 ? <div className="record-empty"><div className="empty-symbol"><Utensils size={19}/></div><strong>{t("nutrition.emptyTitle")}</strong><p>{t("nutrition.emptyBody")}</p></div> : <div className="record-list">{meals.map((meal) => <article className="record-card" key={meal.id}><div className="record-card-head"><div><span className="record-date">{new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(meal.eaten_at))}</span><h3>{meal.name}</h3></div><div className="record-actions"><button type="button" className="record-delete" onClick={() => startEdit(meal)} aria-label={t("nutrition.edit")}><Pencil size={15}/></button><button className="record-delete" onClick={() => setDeleteMealId(meal.id)} aria-label={t("common.delete")}><Trash2 size={15}/></button></div></div>{meal.meal_items.map((item) => <div className="meal-line" key={item.id}><div><b>{item.food_name}</b><span>{item.quantity_g} g · {t(item.source === "usda_fooddata_central" ? "nutrition.verifiedLabel" : item.source === "gemini_estimate" ? "nutrition.aiEstimate" : "nutrition.estimateLabel")}</span></div><strong>{item.calories} kcal</strong><small>P {item.protein_g} · C {item.carbs_g} · F {item.fat_g} g</small></div>)}</article>)}</div>}
  </section><section className="records-form-card"><div className="form-section-head"><span><Sparkles size={15}/></span><div><h2>{t("nutrition.addMeal")}</h2><p>{t("nutrition.addMealBody")}</p></div></div>
    <form className="record-form analyzer-form" onSubmit={analyze}><label>{t("nutrition.describeMeal")}<textarea rows={3} maxLength={3000} value={mealText} onChange={(e) => setMealText(e.target.value)} placeholder={t("nutrition.describeHint")}/></label><div className="photo-sources"><FilePicker capture="environment" accept="image/*" icon="camera" title={t("nutrition.takePhoto")} onFile={setImage}/><FilePicker accept="image/jpeg,image/png,image/webp" title={t("nutrition.photoLabel")} onFile={setImage}/></div>{image && <p className="exercise-hint">{image.name}</p>}<button className="secondary-button" disabled={analyzing || (!mealText.trim() && !image)}>{analyzing ? <LoaderCircle className="spin" size={14}/> : <Sparkles size={14}/>} {t("nutrition.analyze")}</button></form>
    <form className="record-form food-search-form" onSubmit={searchFood}><label>{t("nutrition.searchFood")}<div className="search-row"><input value={search} onChange={(e) => { setSearch(e.target.value); setFoodSearchDone(false); setFoodResults([]); }} minLength={2} placeholder={t("nutrition.searchHint")}/><button aria-label={t("nutrition.searchFood")} disabled={searching || search.trim().length < 2}>{searching ? <LoaderCircle className="spin" size={14}/> : <Search size={14}/>}</button></div></label>{foodResults.length > 0 && <div className="food-results">{foodResults.map((result) => <button type="button" className="food-result" key={result.fdc_id} onClick={() => selectFood(result)}><strong>{result.name}</strong><span>{result.brand ?? result.data_type} · {Math.round(result.calories)} kcal · {Math.round(result.protein_g)} g {t("nutrition.protein_g")} {result.serving_g ? `· ${result.serving_g} g` : ""}</span></button>)}</div>}{foodSearchDone && foodResults.length === 0 && <p className="nutrition-search-empty">{t("nutrition.noSearchResults")}</p>}<small className="estimate-note">{t(foodResults.some((result) => !result.estimate) ? "nutrition.usdaAttribution" : "nutrition.searchNote")}</small></form>
    <form onSubmit={save} ref={mealForm} className="record-form meal-form">{editingId && <div className="meal-editing"><b>{t("nutrition.editing")}</b><button type="button" className="text-link" onClick={cancelEdit}>{t("common.cancel")}</button></div>}<label>{t("nutrition.mealName")}<input maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("nutrition.mealNameHint")}/></label>
      {draft.map((item, index) => <div className="draft-food-item" key={item.key ?? index}><div className="draft-top"><b>{item.source === "usda_fooddata_central" ? t("nutrition.verifiedLabel") : t("nutrition.estimateLabel")}</b><button className="text-icon" type="button" onClick={() => setDraft((current) => current.filter((_, i) => i !== index))} aria-label={t("common.delete")}><Trash2 size={14}/></button></div><input aria-label={t("nutrition.foodName")} value={item.food_name} onChange={(e) => changeDraft(index, "food_name", e.target.value)}/><div className="form-grid"><label>{t("nutrition.portionGrams")}<input type="number" step="any" min="1" max="10000" defaultValue={item.quantity_g} onChange={(e) => changeDraft(index, "quantity_g", e.target.value)}/></label><label>{t("nutrition.calories")}<input type="number" min="0" step="any" value={item.calories} onChange={(e) => changeDraft(index, "calories", e.target.value)}/></label><label>{t("nutrition.protein")}<input type="number" min="0" step="any" value={item.protein_g} onChange={(e) => changeDraft(index, "protein_g", e.target.value)}/></label><label>{t("nutrition.carbs")}<input type="number" min="0" step="any" value={item.carbs_g} onChange={(e) => changeDraft(index, "carbs_g", e.target.value)}/></label><label>{t("nutrition.fat")}<input type="number" min="0" step="any" value={item.fat_g} onChange={(e) => changeDraft(index, "fat_g", e.target.value)}/></label></div></div>)}
      {estimateNote && <p className="estimate-note">{estimateNote}</p>}
      <details className="manual-food-details"><summary>{t("nutrition.manualAdd")}</summary><label>{t("nutrition.foodName")}<input maxLength={160} value={food} onChange={(e) => setFood(e.target.value)}/></label><div className="form-grid"><label>{t("nutrition.portionGrams")}<input type="number" step="any" min="1" max="10000" value={grams} onChange={(e) => setGrams(e.target.value)}/></label><label>{t("nutrition.calories")}<input type="number" min="0" step="any" value={calories} onChange={(e) => setCalories(e.target.value)}/></label><label>{t("nutrition.protein")}<input type="number" min="0" step="any" value={protein} onChange={(e) => setProtein(e.target.value)}/></label><label>{t("nutrition.carbs")}<input type="number" min="0" step="any" value={carbs} onChange={(e) => setCarbs(e.target.value)}/></label><label>{t("nutrition.fat")}<input type="number" min="0" step="any" value={fat} onChange={(e) => setFat(e.target.value)}/></label></div><button type="button" className="secondary-button" onClick={addManualItem}><Plus size={14}/>{t("nutrition.addItem")}</button></details>
      <p className="estimate-note">{t("nutrition.manualEstimate")}</p>{error && <p className="form-error">{error}</p>}<button className="auth-submit" disabled={busy || (draft.length === 0 && !food.trim())}>{busy ? <LoaderCircle className="spin" size={16}/> : t(editingId ? "nutrition.saveChanges" : "nutrition.saveMeal")}{editingId ? <Pencil size={16}/> : <Plus size={16}/>}</button></form></section></div><DeleteConfirmDialog open={deleteMealId !== null} message={t("nutrition.confirmDelete")} cancelLabel={t("common.cancel")} confirmLabel={t("common.delete")} onCancel={() => setDeleteMealId(null)} onConfirm={() => { const id = deleteMealId; setDeleteMealId(null); if (id) void remove(id); }}/></>;
}
