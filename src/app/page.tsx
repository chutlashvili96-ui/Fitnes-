"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity, ArrowRight, BarChart3, CalendarDays,
  ChevronDown, Dumbbell, Flame, Leaf, Menu, Plus,
  Settings2, Sparkles, Target, Utensils, Weight,
} from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import type { Language } from "@/lib/i18n";
import { localDateString, localDayBounds } from "@/lib/local-date";
import { WorkoutSection } from "@/components/sections/workout-section";
import { NutritionSection } from "@/components/sections/nutrition-section";
import { ProgressSection } from "@/components/sections/progress-section";
import { CoachSection } from "@/components/sections/coach-section";
import { SettingsSection } from "@/components/sections/settings-section";
import { ProfileSection } from "@/components/sections/profile-section";

type Section = "Home" | "Workout" | "Nutrition" | "Progress" | "AI Coach" | "Profile" | "Settings";
type DashboardProfile = { display_name: string | null; age: number | null; current_weight_kg: number | null; target_weight_kg: number | null };
type NutritionTargets = { bmr: number | null; tdee: number | null; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; reason: string | null };
type NutritionTotals = { calories: number; protein_g: number; carbs_g: number; fat_g: number };
type DashboardWorkout = { id: string; title: string; scheduled_for: string | null; workout_exercises?: { id: string }[] };
type DashboardEntry = { id: string; measured_at: string; weight_kg: number | null };
type WaterEntry = { id: string; amount_ml: number };
type DashboardSession = { started_at: string; completed_at: string | null; workouts: { title: string } | null };
const nav: { name: Section; key: string; icon: typeof Activity }[] = [
  { name: "Home", key: "nav.home", icon: Activity }, { name: "Workout", key: "nav.workout", icon: Dumbbell },
  { name: "Nutrition", key: "nav.nutrition", icon: Utensils }, { name: "Progress", key: "nav.progress", icon: BarChart3 },
  { name: "AI Coach", key: "nav.coach", icon: Sparkles },
];
const mobileNav: { name: Section; key: string; icon: typeof Activity }[] = [
  { name: "Home", key: "nav.home", icon: Activity }, { name: "Nutrition", key: "nav.nutrition", icon: Utensils },
  { name: "Workout", key: "nav.workout", icon: Dumbbell }, { name: "AI Coach", key: "nav.coach", icon: Sparkles },
  { name: "Profile", key: "nav.profile", icon: Weight },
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
  const [progressEntries, setProgressEntries] = useState<DashboardEntry[]>([]);
  const [waterEntries, setWaterEntries] = useState<WaterEntry[]>([]);
  const [todayWorkout, setTodayWorkout] = useState<DashboardSession | null>(null);
  const [weekSessions, setWeekSessions] = useState<DashboardSession[]>([]);
  const [weeklySessionsAvailable, setWeeklySessionsAvailable] = useState<boolean | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const waterTarget = profile?.current_weight_kg ? Math.round(profile.current_weight_kg * 35 / 250) * 250 : 2000;
  const refreshDashboard = useCallback(() => {
    let activeRequest = true;
    let pending = 6;
    setDashboardLoading(true);
    const settled = () => { pending -= 1; if (activeRequest && pending === 0) setDashboardLoading(false); };
    void fetch("/api/profile").then(async (response) => response.ok ? response.json() as Promise<{ profile: DashboardProfile; nutrition: NutritionTargets }> : null).then((result) => { if (activeRequest && result) { setProfile(result.profile); setNutrition(result.nutrition); } }).catch(() => undefined).finally(settled);
    const dayBounds = localDayBounds();
    void fetch(`/api/nutrition?date=${dayBounds.date}&from=${encodeURIComponent(dayBounds.from)}&to=${encodeURIComponent(dayBounds.to)}`).then(async (response) => response.ok ? response.json() as Promise<{ totals: NutritionTotals }> : null).then((result) => { if (activeRequest && result) setConsumed(result.totals); }).catch(() => undefined).finally(settled);
    void fetch("/api/workouts").then(async (response) => response.ok ? response.json() as Promise<{ workouts: DashboardWorkout[] }> : null).then((result) => {
      if (!activeRequest || !result) return;
      const today = localDateString();
      setNextWorkout(result.workouts.filter((workout) => !workout.scheduled_for || workout.scheduled_for >= today).sort((a, b) => (a.scheduled_for ?? "9999").localeCompare(b.scheduled_for ?? "9999"))[0] ?? null);
    }).catch(() => undefined).finally(settled);
    void fetch("/api/progress").then(async (response) => response.ok ? response.json() as Promise<{ entries: DashboardEntry[] }> : null).then((result) => { if (activeRequest && result) { setProgressEntries(result.entries); setLatestProgress(result.entries.slice().reverse().find((entry) => entry.weight_kg !== null) ?? result.entries.at(-1) ?? null); } }).catch(() => undefined).finally(settled);
    void fetch(`/api/water?date=${dayBounds.date}`).then(async (response) => response.ok ? response.json() as Promise<{ entries: WaterEntry[] }> : null).then((result) => { if (activeRequest && result) setWaterEntries(result.entries); }).catch(() => undefined).finally(settled);
    void fetch("/api/workout-sessions").then(async (response) => response.ok ? response.json() as Promise<{ sessions: DashboardSession[] }> : null).then((result) => {
      if (!activeRequest) return;
      if (!result) { setWeeklySessionsAvailable(false); return; }
      const today = localDateString();
      setTodayWorkout(result.sessions.find((session) => localDateString(new Date(session.started_at)) === today) ?? null);
      setWeekSessions(result.sessions);
      setWeeklySessionsAvailable(true);
    }).catch(() => { if (activeRequest) setWeeklySessionsAvailable(false); }).finally(settled);
    return () => { activeRequest = false; };
  }, []);
  useEffect(() => {
    const cancelRequest = refreshDashboard();
    const onChange = () => { cancelRequest(); refreshDashboard(); };
    window.addEventListener("formai:data-change", onChange);
    return () => { cancelRequest(); window.removeEventListener("formai:data-change", onChange); };
  }, [refreshDashboard]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "home.morning" : hour < 18 ? "home.afternoon" : "home.evening";
  const activeKey = active === "Settings" ? "nav.settings" : active === "Profile" ? "nav.profile" : nav.find((item) => item.name === active)?.key ?? "nav.home";
  const title = active === "Home" ? profile?.display_name ? `${t(greeting)}, ${profile.display_name}.` : t("home.title") : t(activeKey);
  const subtitle = active === "Home" ? t("home.subtitle") : active === "Settings" ? t("settings.body") : active === "Profile" ? t("section.profileSubtitle") : t(`section.${active === "AI Coach" ? "coach" : active.toLowerCase()}Subtitle`);
  const locale = language === "ka" ? "ka-GE" : language === "de" ? "de-DE" : "en";
  const number = (value: number | null | undefined) => value === null || value === undefined ? "—" : new Intl.NumberFormat(locale).format(Math.round(value));
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - (6 - index));
    const dateKey = localDateString(day);
    const count = weekSessions.filter((session) => session.completed_at && localDateString(new Date(session.started_at)) === dateKey).length;
    return { dateKey, label: new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(day), count, today: index === 6 };
  });
  const completedThisWeek = weekDays.reduce((sum, day) => sum + day.count, 0);
  const maxWeekSessions = Math.max(1, ...weekDays.map((day) => day.count));
  const weightEntries30d = progressEntries.filter((entry) => {
    if (entry.weight_kg === null) return false;
    const measured = new Date(`${entry.measured_at}T12:00:00`);
    const earliest = new Date();
    earliest.setHours(0, 0, 0, 0);
    earliest.setDate(earliest.getDate() - 30);
    return measured >= earliest;
  });
  const weightValues = weightEntries30d.map((entry) => entry.weight_kg as number);
  const weightMin = Math.min(...weightValues);
  const weightMax = Math.max(...weightValues);
  const weightPolyline = weightValues.map((value, index) => {
    const x = weightValues.length < 2 ? 50 : 4 + index / (weightValues.length - 1) * 92;
    const y = weightMax === weightMin ? 30 : 54 - ((value - weightMin) / (weightMax - weightMin)) * 44;
    return `${x},${y}`;
  }).join(" ");

  return (
    <main className="app-shell">
      <aside id="primary-navigation" className={`sidebar ${menuOpen ? "sidebar-open" : ""}`} aria-label={t("app.mobileNavigation")}>
        <div className="brand"><span className="brand-mark">f.</span><span>FORM<span className="brand-ai">AI</span></span></div>
        <div className="workspace-label">{t("app.space")}</div>
        <nav className="primary-nav" aria-label="Main navigation">
          {nav.map(({ name, key, icon: Icon }) => <button key={name} type="button" onClick={() => { setActive(name); setMenuOpen(false); }} className={`nav-item ${active === name ? "selected" : ""}`} aria-current={active === name ? "page" : undefined}>
            <Icon size={18} strokeWidth={1.8} /><span>{t(key)}</span>{name === "AI Coach" && <span className="nav-new">AI</span>}
          </button>)}
        </nav>
        <div className="sidebar-bottom">
          <button type="button" className={`nav-item ${active === "Settings" ? "selected" : ""}`} onClick={() => { setActive("Settings"); setMenuOpen(false); }} aria-current={active === "Settings" ? "page" : undefined}><Settings2 size={18} strokeWidth={1.8}/><span>{t("nav.settings")}</span></button>
          <button type="button" className="profile-chip" onClick={() => { setActive("Profile"); setMenuOpen(false); }} aria-current={active === "Profile" ? "page" : undefined}><div className="avatar">{profile?.display_name?.slice(0, 1).toLocaleUpperCase() ?? "F"}</div><div className="profile-copy"><strong>{profile?.display_name ?? t("app.profile")}</strong><span>{t("app.personal")}</span></div><ChevronDown size={15}/></button>
        </div>
      </aside>

      {menuOpen && <button className="mobile-scrim" aria-label={t("app.close")} onClick={() => setMenuOpen(false)} />}
      <section className="main-panel">
        <header className="topbar">
          <button type="button" className="mobile-menu icon-button" aria-label={t("app.openMenu")} aria-expanded={menuOpen} aria-controls="primary-navigation" onClick={() => setMenuOpen(true)}><Menu size={20}/></button>
          <div className="breadcrumb">{t("app.breadcrumb")} <span>/</span> <b>{t(activeKey).toLocaleUpperCase(language)}</b></div>
          <div className="top-actions"><span className="date-pill"><CalendarDays size={15}/> {new Intl.DateTimeFormat(locale, { weekday: "short", month: "short", day: "numeric" }).format(new Date())}</span><label className="language-select-wrap"><span className="sr-only">{t("language.label")}</span><select className="language-select" value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label={t("language.label")}><option value="en">EN</option><option value="ka">ქარ</option><option value="de">DE</option></select></label></div>
        </header>

        <div className="content">
          <div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> {t("app.wellness")}</div><h1>{title}</h1><p className="page-subtitle">{subtitle}</p>{profile && <div className="profile-summary"><Weight size={14}/><span>{t("home.currentWeight")}: <b>{number(profile.current_weight_kg)} kg</b></span><i>·</i><span>{t("home.targetWeight")}: <b>{number(profile.target_weight_kg)} kg</b></span></div>}</div><button className="profile-setup" onClick={() => location.assign("/onboarding")}><span className="setup-icon"><Plus size={16}/></span> {profile ? t("home.editProfile") : t("home.setupProfile")} <ArrowRight size={15}/></button></div>

          {active === "Home" ? <>
            <div className="overview-heading"><div><h2>{t("home.glance")}</h2><p>{t("home.targets")}</p></div><button className="quiet-link" onClick={() => setActive("Progress")}>{t("home.viewProgress")} <ArrowRight size={15}/></button></div>
            <div className="metric-grid">
              <article className="metric-card calorie-card"><div className="metric-head"><span>{t("home.energy")}</span><span className="metric-icon"><Flame size={16}/></span></div><div className="metric-empty"><div className="ring"><div className="ring-center"><Flame size={21}/></div></div><div><strong>{number(nutrition?.calories)} <small>kcal</small></strong><p>{nutrition?.calories ? t("home.estimatedTarget") : t(nutrition?.reason === "adult_profile_required" ? "home.adultTargetNotice" : nutrition?.reason ? "home.moreDetails" : "home.setTarget")}</p></div></div>{nutrition?.calories && <><div className="calorie-details"><span>{t("home.bmr")} <b>{number(nutrition.bmr)}</b></span><span>{t("home.tdeeEstimate")} <b>{number(nutrition.tdee)}</b></span></div><p className="calorie-note">{t("home.estimateNote")}</p></>}<div className="metric-foot"><span>{t("home.consumed")} <b>{number(consumed?.calories)}</b></span><span>{t("home.remaining")} <b>{number(nutrition?.calories == null ? null : Math.max(0, nutrition.calories - (consumed?.calories ?? 0)))}</b></span></div></article>
              <article className="metric-card"><div className="metric-head"><span>{t("home.macros")}</span><span className="metric-icon"><Leaf size={16}/></span></div><div className="macro-list"><Macro label={t("home.protein")} color="green" hint={t("home.macroHint")} target={nutrition?.protein_g} amount={consumed?.protein_g} format={number}/><Macro label={t("home.carbs")} color="yellow" hint={t("home.macroHint")} target={nutrition?.carbs_g} amount={consumed?.carbs_g} format={number}/><Macro label={t("home.fat")} color="orange" hint={t("home.macroHint")} target={nutrition?.fat_g} amount={consumed?.fat_g} format={number}/></div><button className="card-link" onClick={() => setActive("Nutrition")}>{t("home.openNutrition")} <ArrowRight size={14}/></button></article>
              <article className="metric-card activity-card"><div className="metric-head"><span>{t("home.activity")}</span><span className="metric-icon"><Activity size={16}/></span></div><div className="activity-empty"><div className="activity-glyph"><Activity size={23}/></div>{todayWorkout ? <><strong>{todayWorkout.completed_at ? t("home.workoutDone") : t("home.workoutInProgress")}</strong><p>{todayWorkout.workouts?.title ?? t("workout.session")}<br/>{new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(new Date(todayWorkout.started_at))}</p></> : latestProgress?.weight_kg ? <><strong>{number(latestProgress.weight_kg)} kg</strong><p>{t("home.currentWeight")}<br/>{new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(`${latestProgress.measured_at}T12:00:00`))}</p></> : <><strong>{t("home.makeToday")}</strong><p>{t("home.movement")}<br/>{t("home.smallStep")}</p></>}</div><button className="card-link" onClick={() => setActive(todayWorkout && !todayWorkout.completed_at ? "Workout" : "Progress")}>{todayWorkout && !todayWorkout.completed_at ? t("home.openWorkout") : t("home.addCheckin")} <ArrowRight size={14}/></button></article>
              <WaterCard entries={waterEntries} target={waterTarget} format={number} t={t} onUpdated={() => window.dispatchEvent(new Event("formai:data-change"))}/>
            </div>

            <div className="lower-grid">
              <article className="feature-card workout-feature"><div className="feature-top"><div><div className="feature-label"><Dumbbell size={15}/> {t("home.training")}</div><h3>{t("home.nextSession")}</h3></div><span className="feature-ornament"><Activity size={39}/></span></div><div className="empty-divider"/><div className="inline-empty"><div className="empty-symbol"><CalendarDays size={19}/></div><div><strong>{nextWorkout?.title ?? t("home.nonePlanned")}</strong><p>{nextWorkout ? `${nextWorkout.workout_exercises?.length ?? 0} · ${nextWorkout.scheduled_for ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(`${nextWorkout.scheduled_for}T12:00:00`)) : t("workout.noDate")}` : t("home.buildRoutine")}</p></div></div><button className="primary-button" onClick={() => setActive("Workout")}>{nextWorkout ? t("workout.listTitle") : t("home.exploreWorkouts")} <ArrowRight size={16}/></button></article>
              <article className="feature-card progress-feature"><div className="feature-top"><div><div className="feature-label"><Target size={15}/> {t("home.journey")}</div><h3>{t("home.weeklyActivity")}</h3></div><div className="trend-badge"><Dumbbell size={14}/> {number(completedThisWeek)} {t("home.workoutsThisWeek")}</div></div><div className="weekly-chart" aria-label={`${t("home.weeklyActivity")}: ${number(completedThisWeek)} ${t("home.workoutsThisWeek")}`}>
                {weekDays.map((day) => <div className={`weekly-day ${day.today ? "today" : ""}`} key={day.dateKey} aria-label={`${day.dateKey}: ${day.count}`}><div className="weekly-bar-track"><span style={{ height: `${day.count ? Math.max(14, day.count / maxWeekSessions * 100) : 4}%` }}/></div><span className="weekly-day-label">{day.label}</span></div>)}
              </div><p className="weekly-caption">{dashboardLoading ? t("home.loading") : weeklySessionsAvailable === false ? t("home.weeklyUnavailable") : completedThisWeek ? t("home.weeklyActivity") : t("home.noWeeklyWorkouts")}</p><div className="weekly-latest">{latestProgress?.weight_kg ? <span>{t("home.currentWeight")}: <b>{number(latestProgress.weight_kg)} kg</b></span> : <span>{t("home.addCheckin")}</span>}</div><button className="card-link" onClick={() => setActive("Progress")}>{t("home.goProgress")} <ArrowRight size={14}/></button></article>
              <article className="feature-card weight-feature"><div className="feature-top"><div><div className="feature-label"><Weight size={15}/> {t("home.weightTrend")}</div><h3>{weightEntries30d.at(-1)?.weight_kg != null ? `${number(weightEntries30d.at(-1)?.weight_kg)} kg` : t("home.weightTrend")}</h3></div>{weightEntries30d.length > 1 && <div className="trend-badge">{number((weightEntries30d.at(-1)?.weight_kg ?? 0) - (weightEntries30d[0]?.weight_kg ?? 0))} kg</div>}</div><div className="weight-chart" role="img" aria-label={weightEntries30d.length ? `${t("home.weightTrend")}, ${weightEntries30d.length} ${t("home.weightEntries")}` : t("home.noWeightTrend")}>
                {weightEntries30d.length ? <><div className="weight-chart-guides"><i/><i/><i/></div><svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><polyline points={weightPolyline} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />{weightValues.length === 1 && <circle cx="50" cy="30" r="3" fill="currentColor"/>}</svg></> : <div className="weight-chart-empty"><Weight size={20}/><span>{t("home.noWeightTrend")}</span></div>}
              </div><p className="weekly-caption">{weightEntries30d.length ? t("home.weightEntries") : t("home.addCheckin")}</p><button className="card-link" onClick={() => setActive("Progress")}>{t("home.goProgress")} <ArrowRight size={14}/></button></article>
            </div>

            <div className="bottom-note"><span className="note-spark"><Sparkles size={16}/></span><div><strong>{t("home.smallSteps")}</strong><p>{t("home.ecosystem")}</p></div><button onClick={() => setActive("AI Coach")} aria-label={t("nav.coach")}><ArrowRight size={17}/></button></div>
          </> : <SectionView section={active} t={t} targets={nutrition} onSettings={() => setActive("Settings")}/>}
          <footer className="footer"><span>FORM AI <i>·</i> {t("app.footer")}</span></footer>
        </div>
      </section>
      <nav className="mobile-bottom-nav" aria-label={t("app.mobileNavigation")}>
        {mobileNav.map(({ name, key, icon: Icon }) => <button key={name} type="button" className={active === name ? "mobile-nav-item selected" : "mobile-nav-item"} onClick={() => setActive(name)} aria-current={active === name ? "page" : undefined}>
          <Icon size={19} strokeWidth={1.9}/><span>{t(key)}</span>
        </button>)}
      </nav>
    </main>
  );
}

function WaterCard({ entries, target, format, t, onUpdated }: { entries: WaterEntry[]; target: number; format: (value: number) => string; t: (key: string) => string; onUpdated: () => void }) {
  const [busy, setBusy] = useState(false);
  const total = entries.reduce((sum, entry) => sum + Number(entry.amount_ml), 0);
  const addWater = async (amount_ml: number) => {
    setBusy(true);
    try { const response = await fetch("/api/water", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ amount_ml, logged_on: localDateString() }) }); if (response.ok) onUpdated(); }
    finally { setBusy(false); }
  };
  return <article className="metric-card water-card"><div className="metric-head"><span>{t("water.title")}</span><span className="metric-icon">◉</span></div><strong className="water-total">{format(total)} <small>/ {format(target)} ml</small></strong><div className="target-track"><span style={{ width: `${Math.min(100, Math.round(total / target * 100))}%` }}/></div><p className="water-remaining">{format(Math.max(0, target - total))} ml {t("water.remaining")}</p><div className="water-actions"><button disabled={busy} onClick={() => void addWater(250)}>+250</button><button disabled={busy} onClick={() => void addWater(500)}>+500</button></div></article>;
}

function Macro({ label, color, hint, target, amount, format }: { label: string; color: string; hint: string; target?: number | null; amount?: number; format: (value: number | null | undefined) => string }) {
  const width = target ? Math.min(100, Math.round((amount ?? 0) / target * 100)) : 0;
  return <div className="macro-row"><div className="macro-label"><span className={`macro-dot ${color}`}/><span>{label}</span><b>{format(amount)} <small>/ {format(target)} g</small></b></div><div className="macro-track"><span className={color} style={{ width: `${width}%` }}/></div><div className="macro-hint">{hint}</div></div>;
}

function SectionView({ section, t, targets, onSettings }: { section: Section; t: (key: string) => string; targets: NutritionTargets | null; onSettings: () => void }) {
  if (section === "Workout") return <WorkoutSection t={t}/>;
  if (section === "Nutrition") return <NutritionSection t={t} targets={targets}/>;
  if (section === "Progress") return <ProgressSection t={t}/>;
  if (section === "AI Coach") return <CoachSection t={t}/>;
  if (section === "Profile") return <ProfileSection t={t} onSettings={onSettings}/>;
  return <SettingsSection t={t}/>;
}
