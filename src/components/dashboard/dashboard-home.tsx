"use client";

import { useState } from "react";
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Dumbbell, Flame, Plus, Sparkles, Weight } from "lucide-react";
import { localDateString } from "@/lib/local-date";

type Props = {
  t: (key: string) => string;
  locale: string;
  greeting: string;
  profileName: string | null;
  loading: boolean;
  caloriesTarget: number | null;
  consumed: { calories: number; protein_g: number; carbs_g: number; fat_g: number } | null;
  macroTargets: { protein_g: number | null; carbs_g: number | null; fat_g: number | null };
  todayWorkout: { started_at: string; completed_at: string | null; workouts: { title: string } | null } | null;
  nextWorkout: { title: string; scheduled_for: string | null; workout_exercises?: { id: string }[] } | null;
  weekDays: { dateKey: string; label: string; count: number; today: boolean }[];
  completedThisWeek: number;
  weeklyAvailable: boolean | null;
  latestWeight: number | null;
  weightEntries: { measured_at: string; weight_kg: number | null }[];
  water: { total: number | null; target: number | null; loading: boolean; onUpdated: () => void };
  onNavigate: (section: "Workout" | "Nutrition" | "Progress" | "AI Coach" | "Profile") => void;
};

export function DashboardHome(props: Props) {
  const { t, locale, loading, consumed, macroTargets, water, weekDays, completedThisWeek, latestWeight, weightEntries } = props;
  const [waterBusy, setWaterBusy] = useState(false);
  const calories = consumed?.calories ?? null;
  const caloriePercent = props.caloriesTarget && calories !== null ? Math.min(100, Math.round(calories / props.caloriesTarget * 100)) : 0;
  const greeting = props.profileName ? `${t(props.greeting)}, ${props.profileName}.` : t("home.title");
  const dateLabel = new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric" }).format(new Date());
  const format = (value: number | null | undefined) => value == null ? "—" : new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(value));
  const formatWeight = (value: number | null | undefined) => value == null ? "—" : new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
  const workoutTitle = props.todayWorkout?.workouts?.title ?? props.nextWorkout?.title;
  const workoutTime = props.todayWorkout ? new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(new Date(props.todayWorkout.started_at)) : props.nextWorkout?.scheduled_for ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(`${props.nextWorkout.scheduled_for}T12:00:00`)) : null;
  const maxSessions = Math.max(1, ...weekDays.map((day) => day.count));
  const weights = weightEntries.filter((entry) => entry.weight_kg !== null).map((entry) => entry.weight_kg as number);
  const minWeight = Math.min(...weights);
  const maxWeight = Math.max(...weights);
  const line = weights.map((value, index) => {
    const x = weights.length < 2 ? 50 : 3 + (index / (weights.length - 1)) * 94;
    const y = maxWeight === minWeight ? 30 : 52 - ((value - minWeight) / (maxWeight - minWeight)) * 42;
    return `${x},${y}`;
  }).join(" ");

  async function addWater(amount: number) {
    setWaterBusy(true);
    try {
      const response = await fetch("/api/water", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ amount_ml: amount, logged_on: localDateString() }) });
      if (response.ok) water.onUpdated();
    } finally { setWaterBusy(false); }
  }

  return <div className="dashboard-home">
    <section className="dashboard-intro">
      <div className="dashboard-intro-copy"><span className="dashboard-kicker"><i/> FORM AI · YOUR TRAINING SPACE</span><h1>{greeting}</h1><p>{dateLabel} <span>·</span> {t("home.subtitle")}</p></div>
      <div className="dashboard-athlete-art" aria-hidden="true"><div className="athlete-halo"/><svg viewBox="0 0 180 230" role="presentation"><defs><linearGradient id="athlete-shade" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#caff3e" stopOpacity=".45"/><stop offset=".45" stopColor="#899294" stopOpacity=".26"/><stop offset="1" stopColor="#14191b" stopOpacity=".05"/></linearGradient></defs><path fill="url(#athlete-shade)" d="M99 12c-18 1-30 17-28 35 1 9 5 15 11 20-8 8-19 12-31 17-21 9-30 24-34 48l-8 72c-2 17 10 27 28 27h123c12 0 18-8 15-20l-16-76c-5-22-14-37-34-47l-22-12 1-14c8-6 11-15 11-25 0-16-6-26-16-25z"/><path fill="none" stroke="#d9e4d5" strokeOpacity=".2" strokeWidth="1.4" d="M80 65c5 10 15 15 25 13m-54 20c13 7 28 6 40-2m24 0c13 8 27 9 39 3M61 118c3 18 7 33 12 45m50-46c-2 17-6 32-11 45"/></svg><span className="art-glow"/></div>
    </section>

    <section className="daily-focus-card" aria-label={t("home.glance")}>
      <div className="focus-heading"><div><span>{t("home.energy")}</span><h2>{t("home.todaysIntake")}</h2></div><span className="focus-flame"><Flame size={17}/></span></div>
      <div className="focus-content">
        <div className="calorie-ring" style={{ "--ring-value": `${caloriePercent}%` } as React.CSSProperties} role="img" aria-label={props.caloriesTarget && calories !== null ? `${format(calories)} of ${format(props.caloriesTarget)} kilocalories, ${caloriePercent}%` : t("home.setTarget")}>
          <div className="calorie-ring-inner"><Flame size={17}/><strong>{loading ? "—" : format(calories)}</strong><span>/ {format(props.caloriesTarget)} kcal</span><b>{props.caloriesTarget && calories !== null ? `${caloriePercent}%` : "—"}</b></div>
        </div>
        <div className="macro-stack">
          <MacroGauge name={t("home.protein")} amount={consumed?.protein_g} target={macroTargets.protein_g} unit="g" color="lime" format={format}/>
          <MacroGauge name={t("home.carbs")} amount={consumed?.carbs_g} target={macroTargets.carbs_g} unit="g" color="blue" format={format}/>
          <MacroGauge name={t("home.fat")} amount={consumed?.fat_g} target={macroTargets.fat_g} unit="g" color="amber" format={format}/>
        </div>
      </div>
      <div className="focus-foot"><span>{t("home.remaining")}</span><strong>{props.caloriesTarget == null || calories === null || loading ? "—" : format(Math.max(0, props.caloriesTarget - calories))} kcal</strong><span className="focus-foot-note">{props.caloriesTarget ? t("home.estimateNote") : t("home.setTarget")}</span></div>
    </section>

    <button type="button" className="today-workout-card" onClick={() => props.onNavigate("Workout")}>
      <span className="workout-card-icon"><Dumbbell size={21}/></span><span className="today-workout-copy"><small>{t("home.training")}</small><strong>{workoutTitle ?? t("home.nonePlanned")}</strong><span>{props.todayWorkout ? props.todayWorkout.completed_at ? t("home.workoutDone") : t("home.workoutInProgress") : props.nextWorkout ? `${props.nextWorkout.workout_exercises?.length ?? 0} ${t("workout.exercises")}` : t("home.buildRoutine")}{workoutTime ? ` · ${workoutTime}` : ""}</span></span><span className="workout-card-arrow"><ArrowRight size={18}/></span>
    </button>

    <div className="dashboard-chart-grid">
      <section className="dashboard-chart-card weekly-card"><header><div><span className="dashboard-card-eyebrow">{t("home.journey")}</span><h2>{t("home.weeklyActivity")}</h2></div><div className="week-count"><strong>{loading || props.weeklyAvailable === false ? "—" : format(completedThisWeek)}</strong><span>{t("home.workoutsThisWeek")}</span></div></header>
        <div className="weekly-chart premium-week-chart" role="img" aria-label={`${t("home.weeklyActivity")}: ${format(completedThisWeek)} ${t("home.workoutsThisWeek")}`}>
          {weekDays.map((day) => <div className={`weekly-day ${day.today ? "today" : ""}`} key={day.dateKey} aria-label={`${day.dateKey}: ${day.count}`}><div className="weekly-bar-track"><span style={{ height: `${day.count ? Math.max(12, day.count / maxSessions * 100) : 3}%` }}/></div><span className="weekly-day-label">{day.label}</span></div>)}
        </div>
        <p className="chart-footnote">{loading ? t("home.loading") : props.weeklyAvailable === false ? t("home.weeklyUnavailable") : completedThisWeek ? t("home.weeklyActivity") : t("home.noWeeklyWorkouts")}</p>
      </section>

      <section className="dashboard-chart-card weight-card"><header><div><span className="dashboard-card-eyebrow">{t("home.weightTrend")}</span><h2>{latestWeight == null ? "—" : `${formatWeight(latestWeight)} kg`}</h2></div>{weights.length > 1 && <span className="weight-delta">{weights.at(-1)! < weights[0]! ? <ArrowDownRight size={14}/> : <ArrowUpRight size={14}/>} {formatWeight(weights.at(-1)! - weights[0]!)} kg</span>}</header>
        <div className="weight-chart premium-weight-chart" role="img" aria-label={weights.length ? `${t("home.weightTrend")}, ${weights.length} ${t("home.weightEntries")}` : t("home.noWeightTrend")}>
          {weights.length ? <><div className="weight-chart-guides"><i/><i/><i/></div><svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="weight-fill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="currentColor" stopOpacity=".26"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs><polygon points={`0,60 ${line} 100,60`} fill="url(#weight-fill)"/><polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>{weights.length === 1 && <circle cx="50" cy="30" r="3.5" fill="currentColor"/>}</svg></> : <div className="weight-chart-empty"><Weight size={20}/><span>{t("home.noWeightTrend")}</span></div>}
        </div><p className="chart-footnote">{weights.length ? t("home.weightEntries") : t("home.addCheckin")}</p>
      </section>
    </div>

    <section className="dashboard-water-card"><div className="water-card-heading"><span><Activity size={17}/>{t("water.title")}</span><strong>{water.loading ? "—" : format(water.total)} <small>/ {water.target === null ? "—" : format(water.target)} ml</small></strong></div><div className="dashboard-water-track"><span style={{ width: `${water.loading || water.total === null || water.target === null ? 0 : Math.min(100, Math.round(water.total / water.target * 100))}%` }}/></div><div className="dashboard-water-foot"><span>{water.loading || water.total === null ? "—" : water.target === null ? t("home.setTarget") : `${format(Math.max(0, water.target - water.total))} ml ${t("water.remaining")}`}</span><div><button type="button" disabled={waterBusy || water.loading} onClick={() => void addWater(250)}><Plus size={13}/>250</button><button type="button" disabled={waterBusy || water.loading} onClick={() => void addWater(500)}><Plus size={13}/>500</button></div></div></section>

    <button type="button" className="dashboard-coach-link" onClick={() => props.onNavigate("AI Coach")}><span><Sparkles size={17}/></span><span><strong>{t("coach.chatTitle")}</strong><small>{t("home.coachPrompt")}</small></span><ArrowRight size={17}/></button>
  </div>;
}

function MacroGauge({ name, amount, target, unit, color, format }: { name: string; amount: number | undefined; target: number | null; unit: string; color: string; format: (value: number | null | undefined) => string }) {
  const ratio = target ? Math.min(1, (amount ?? 0) / target) : 0;
  return <div className={`macro-gauge ${color}`}><div className="macro-gauge-copy"><span>{name}</span><strong>{format(amount)} <small>/ {format(target)} {unit}</small></strong></div><div className="macro-gauge-track"><span style={{ width: `${Math.round(ratio * 100)}%` }}/></div></div>;
}
