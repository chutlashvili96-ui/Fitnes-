"use client";

import { useEffect, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowRight, BarChart3, CalendarDays,
  ChevronDown, Dumbbell, Flame, Leaf, Menu, Plus,
  Settings2, Sparkles, Target, Utensils, Weight,
} from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import type { Language } from "@/lib/i18n";
import { WorkoutSection } from "@/components/sections/workout-section";
import { NutritionSection } from "@/components/sections/nutrition-section";
import { ProgressSection } from "@/components/sections/progress-section";
import { CoachSection } from "@/components/sections/coach-section";
import { SettingsSection } from "@/components/sections/settings-section";

type Section = "Home" | "Workout" | "Nutrition" | "Progress" | "AI Coach" | "Settings";
type DashboardProfile = { display_name: string | null; age: number | null; current_weight_kg: number | null; target_weight_kg: number | null };
type NutritionTargets = { bmr: number | null; tdee: number | null; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; reason: string | null };
type NutritionTotals = { calories: number; protein_g: number; carbs_g: number; fat_g: number };
type DashboardWorkout = { id: string; title: string; scheduled_for: string | null; workout_exercises?: { id: string }[] };
type DashboardEntry = { id: string; measured_at: string; weight_kg: number | null };
const nav: { name: Section; key: string; icon: typeof Activity }[] = [
  { name: "Home", key: "nav.home", icon: Activity }, { name: "Workout", key: "nav.workout", icon: Dumbbell },
  { name: "Nutrition", key: "nav.nutrition", icon: Utensils }, { name: "Progress", key: "nav.progress", icon: BarChart3 },
  { name: "AI Coach", key: "nav.coach", icon: Sparkles },
];

export default function HomePage() {
  const [active, setActive] = useState<Section>("Home");
  const [menuOpen, setMenuOpen] = useState(false);
  const { language, setLanguage, t } = useLanguage();
  const [profile, setProfile] = useState<DashboardProfile | null>(null);
  const [nutrition, setNutrition] = useState<NutritionTargets | null>(null);
  const [consumed, setConsumed] = useState<NutritionTotals | null>(null);
  const [nextWorkout, setNextWorkout] = useState<DashboardWorkout | null>(null);
  const [latestProgress, setLatestProgress] = useState<DashboardEntry | null>(null);
  useEffect(() => {
    let activeRequest = true;
    void fetch("/api/profile").then(async (response) => {
      if (!response.ok) return null;
      return response.json() as Promise<{ profile: DashboardProfile; nutrition: NutritionTargets }>;
    }).then((result) => {
      if (activeRequest && result) { setProfile(result.profile); setNutrition(result.nutrition); }
    }).catch(() => undefined);
    void fetch("/api/nutrition").then(async (response) => response.ok ? response.json() as Promise<{ totals: NutritionTotals }> : null).then((result) => {
      if (activeRequest && result) setConsumed(result.totals);
    }).catch(() => undefined);
    void fetch("/api/workouts").then(async (response) => response.ok ? response.json() as Promise<{ workouts: DashboardWorkout[] }> : null).then((result) => {
      if (!activeRequest || !result) return;
      const today = new Date().toISOString().slice(0, 10);
      const upcoming = result.workouts.filter((workout) => !workout.scheduled_for || workout.scheduled_for >= today).sort((a, b) => (a.scheduled_for ?? "9999").localeCompare(b.scheduled_for ?? "9999"));
      setNextWorkout(upcoming[0] ?? null);
    }).catch(() => undefined);
    void fetch("/api/progress").then(async (response) => response.ok ? response.json() as Promise<{ entries: DashboardEntry[] }> : null).then((result) => {
      if (activeRequest && result) setLatestProgress(result.entries.find((entry) => entry.weight_kg !== null) ?? result.entries[0] ?? null);
    }).catch(() => undefined);
    return () => { activeRequest = false; };
  }, []);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "home.morning" : hour < 18 ? "home.afternoon" : "home.evening";
  const activeKey = active === "Settings" ? "nav.settings" : nav.find((item) => item.name === active)?.key ?? "nav.home";
  const title = active === "Home" ? profile?.display_name ? `${t(greeting)}, ${profile.display_name}.` : t("home.title") : t(activeKey);
  const subtitle = active === "Home" ? t("home.subtitle") : active === "Settings" ? t("settings.body") : t(`section.${active === "AI Coach" ? "coach" : active.toLowerCase()}Subtitle`);
  const locale = language === "ka" ? "ka-GE" : language === "de" ? "de-DE" : "en";
  const number = (value: number | null | undefined) => value === null || value === undefined ? "—" : new Intl.NumberFormat(locale).format(Math.round(value));

  return (
    <main className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand"><span className="brand-mark">f.</span><span>FORM<span className="brand-ai">AI</span></span></div>
        <div className="workspace-label">{t("app.space")}</div>
        <nav className="primary-nav" aria-label="Main navigation">
          {nav.map(({ name, key, icon: Icon }) => <button key={name} onClick={() => { setActive(name); setMenuOpen(false); }} className={`nav-item ${active === name ? "selected" : ""}`}>
            <Icon size={18} strokeWidth={1.8} /><span>{t(key)}</span>{name === "AI Coach" && <span className="nav-new">AI</span>}
          </button>)}
        </nav>
        <div className="sidebar-bottom">
          <button className={`nav-item ${active === "Settings" ? "selected" : ""}`} onClick={() => setActive("Settings")}><Settings2 size={18} strokeWidth={1.8}/><span>{t("nav.settings")}</span></button>
          <button className="profile-chip" onClick={() => location.assign("/onboarding")}><div className="avatar">{profile?.display_name?.slice(0, 1).toLocaleUpperCase() ?? "F"}</div><div className="profile-copy"><strong>{profile?.display_name ?? t("app.profile")}</strong><span>{t("app.personal")}</span></div><ChevronDown size={15}/></button>
        </div>
      </aside>

      {menuOpen && <button className="mobile-scrim" aria-label={t("app.close")} onClick={() => setMenuOpen(false)} />}
      <section className="main-panel">
        <header className="topbar">
          <button className="mobile-menu icon-button" aria-label={t("app.openMenu")} onClick={() => setMenuOpen(true)}><Menu size={20}/></button>
          <div className="breadcrumb">{t("app.breadcrumb")} <span>/</span> <b>{t(activeKey).toLocaleUpperCase(language)}</b></div>
          <div className="top-actions"><span className="date-pill"><CalendarDays size={15}/> {new Intl.DateTimeFormat(locale, { weekday: "short", month: "short", day: "numeric" }).format(new Date())}</span><label className="language-select-wrap"><span className="sr-only">{t("language.label")}</span><select className="language-select" value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label={t("language.label")}><option value="en">EN</option><option value="ka">ქარ</option><option value="de">DE</option></select></label></div>
        </header>

        <div className="content">
          <div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> {t("app.wellness")}</div><h1>{title}</h1><p className="page-subtitle">{subtitle}</p>{profile && <div className="profile-summary"><Weight size={14}/><span>{t("home.currentWeight")}: <b>{number(profile.current_weight_kg)} kg</b></span><i>·</i><span>{t("home.targetWeight")}: <b>{number(profile.target_weight_kg)} kg</b></span></div>}</div><button className="profile-setup" onClick={() => location.assign("/onboarding")}><span className="setup-icon"><Plus size={16}/></span> {profile ? t("home.editProfile") : t("home.setupProfile")} <ArrowRight size={15}/></button></div>

          {active === "Home" ? <>
            <div className="overview-heading"><div><h2>{t("home.glance")}</h2><p>{t("home.targets")}</p></div><button className="quiet-link" onClick={() => setActive("Progress")}>{t("home.viewProgress")} <ArrowRight size={15}/></button></div>
            <div className="metric-grid">
              <article className="metric-card calorie-card"><div className="metric-head"><span>{t("home.energy")}</span><span className="metric-icon"><Flame size={16}/></span></div><div className="metric-empty"><div className="ring"><div className="ring-center"><Flame size={21}/></div></div><div><strong>{number(nutrition?.calories)} <small>kcal</small></strong><p>{nutrition?.calories ? t("home.estimatedTarget") : t(nutrition?.reason === "adult_profile_required" ? "home.adultTargetNotice" : nutrition?.reason ? "home.moreDetails" : "home.setTarget")}</p></div></div>{nutrition?.calories && <><div className="calorie-details"><span>{t("home.bmr")} <b>{number(nutrition.bmr)}</b></span><span>{t("home.tdeeEstimate")} <b>{number(nutrition.tdee)}</b></span></div><p className="calorie-note">{t("home.estimateNote")}</p></>}<div className="metric-foot"><span>{t("home.consumed")} <b>{number(consumed?.calories)}</b></span><span>{t("home.goal")} <b>{number(nutrition?.calories)}</b></span></div></article>
              <article className="metric-card"><div className="metric-head"><span>{t("home.macros")}</span><span className="metric-icon"><Leaf size={16}/></span></div><div className="macro-list"><Macro label={t("home.protein")} color="green" hint={t("home.macroHint")} target={nutrition?.protein_g} amount={consumed?.protein_g} format={number}/><Macro label={t("home.carbs")} color="yellow" hint={t("home.macroHint")} target={nutrition?.carbs_g} amount={consumed?.carbs_g} format={number}/><Macro label={t("home.fat")} color="orange" hint={t("home.macroHint")} target={nutrition?.fat_g} amount={consumed?.fat_g} format={number}/></div><button className="card-link" onClick={() => setActive("Nutrition")}>{t("home.openNutrition")} <ArrowRight size={14}/></button></article>
              <article className="metric-card activity-card"><div className="metric-head"><span>{t("home.activity")}</span><span className="metric-icon"><Activity size={16}/></span></div><div className="activity-empty"><div className="activity-glyph"><Activity size={23}/></div>{latestProgress?.weight_kg ? <><strong>{number(latestProgress.weight_kg)} kg</strong><p>{t("home.currentWeight")}<br/>{new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(`${latestProgress.measured_at}T12:00:00`))}</p></> : <><strong>{t("home.makeToday")}</strong><p>{t("home.movement")}<br/>{t("home.smallStep")}</p></>}</div><button className="card-link" onClick={() => setActive("Progress")}>{t("home.addCheckin")} <ArrowRight size={14}/></button></article>
            </div>

            <div className="lower-grid">
              <article className="feature-card workout-feature"><div className="feature-top"><div><div className="feature-label"><Dumbbell size={15}/> {t("home.training")}</div><h3>{t("home.nextSession")}</h3></div><span className="feature-ornament"><Activity size={39}/></span></div><div className="empty-divider"/><div className="inline-empty"><div className="empty-symbol"><CalendarDays size={19}/></div><div><strong>{nextWorkout?.title ?? t("home.nonePlanned")}</strong><p>{nextWorkout ? `${nextWorkout.workout_exercises?.length ?? 0} · ${nextWorkout.scheduled_for ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(`${nextWorkout.scheduled_for}T12:00:00`)) : t("workout.noDate")}` : t("home.buildRoutine")}</p></div></div><button className="primary-button" onClick={() => setActive("Workout")}>{nextWorkout ? t("workout.listTitle") : t("home.exploreWorkouts")} <ArrowRight size={16}/></button></article>
              <article className="feature-card progress-feature"><div className="feature-top"><div><div className="feature-label"><Target size={15}/> {t("home.journey")}</div><h3>{t("home.progressOverTime")}</h3></div><div className="trend-badge"><ArrowDownRight size={15}/> {latestProgress?.weight_kg ? `${number(latestProgress.weight_kg)} kg` : t("home.yourPace")}</div></div><div className="chart-empty"><div className="chart-lines"><span/><span/><span/><span/></div><div className="chart-center"><div className="chart-graphic"><BarChart3 size={23}/></div><strong>{latestProgress ? `${t("home.currentWeight")}: ${number(latestProgress.weight_kg)} kg` : t("home.storyStarts")}</strong><p>{latestProgress ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(`${latestProgress.measured_at}T12:00:00`)) : t("home.addCheckin")}</p></div></div><button className="card-link" onClick={() => setActive("Progress")}>{t("home.goProgress")} <ArrowRight size={14}/></button></article>
            </div>

            <div className="bottom-note"><span className="note-spark"><Sparkles size={16}/></span><div><strong>{t("home.smallSteps")}</strong><p>{t("home.ecosystem")}</p></div><button onClick={() => setActive("AI Coach")} aria-label={t("nav.coach")}><ArrowRight size={17}/></button></div>
          </> : <SectionView section={active} t={t} targets={nutrition}/>}
          <footer className="footer"><span>FORM AI <i>·</i> {t("app.footer")}</span></footer>
        </div>
      </section>
    </main>
  );
}

function Macro({ label, color, hint, target, amount, format }: { label: string; color: string; hint: string; target?: number | null; amount?: number; format: (value: number | null | undefined) => string }) {
  const width = target ? Math.min(100, Math.round((amount ?? 0) / target * 100)) : 0;
  return <div className="macro-row"><div className="macro-label"><span className={`macro-dot ${color}`}/><span>{label}</span><b>{format(amount)} <small>/ {format(target)} g</small></b></div><div className="macro-track"><span className={color} style={{ width: `${width}%` }}/></div><div className="macro-hint">{hint}</div></div>;
}

function SectionView({ section, t, targets }: { section: Section; t: (key: string) => string; targets: NutritionTargets | null }) {
  if (section === "Workout") return <WorkoutSection t={t}/>;
  if (section === "Nutrition") return <NutritionSection t={t} targets={targets}/>;
  if (section === "Progress") return <ProgressSection t={t}/>;
  if (section === "AI Coach") return <CoachSection t={t}/>;
  return <SettingsSection t={t}/>;
}
