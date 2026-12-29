"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity, BarChart3, CalendarDays, ChevronDown, Dumbbell, Menu,
  Settings2, Sparkles, Utensils, UserRound,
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
import { DashboardHome } from "@/components/dashboard/dashboard-home";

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
  { name: "Workout", key: "nav.workout", icon: Dumbbell }, { name: "Progress", key: "nav.progress", icon: BarChart3 },
  { name: "AI Coach", key: "nav.coach", icon: Sparkles }, { name: "Profile", key: "nav.profile", icon: UserRound },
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
  const [waterEntries, setWaterEntries] = useState<WaterEntry[] | null>(null);
  const [todayWorkout, setTodayWorkout] = useState<DashboardSession | null>(null);
  const [weekSessions, setWeekSessions] = useState<DashboardSession[]>([]);
  const [weeklySessionsAvailable, setWeeklySessionsAvailable] = useState<boolean | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const waterTarget = profile?.current_weight_kg ? Math.round(profile.current_weight_kg * 35 / 250) * 250 : null;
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
  const locale = language === "ka" ? "ka-GE" : language === "de" ? "de-DE" : "en";
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() - (6 - index));
    const dateKey = localDateString(day);
    return { dateKey, label: new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(day), count: weekSessions.filter((session) => session.completed_at && localDateString(new Date(session.started_at)) === dateKey).length, today: index === 6 };
  });
  const completedThisWeek = weekDays.reduce((sum, day) => sum + day.count, 0);
  const weightEntries30d = progressEntries.filter((entry) => {
    if (entry.weight_kg === null) return false;
    const earliest = new Date(); earliest.setHours(0, 0, 0, 0); earliest.setDate(earliest.getDate() - 30);
    return new Date(`${entry.measured_at}T12:00:00`) >= earliest;
  });

  return (
    <main className="app-shell">
      <aside id="primary-navigation" className={`sidebar ${menuOpen ? "sidebar-open" : ""}`} aria-label={t("app.mobileNavigation")}>
        <div className="brand"><span className="brand-mark">f.</span><span>FORM<span className="brand-ai">AI</span></span></div>
        <div className="workspace-label">{t("app.space")}</div>
        <nav className="primary-nav" aria-label="Main navigation">
          {nav.map(({ name, key, icon: Icon }) => <button key={name} type="button" onClick={() => { setActive(name); setMenuOpen(false); }} className={`nav-item ${name === "AI Coach" ? "ai-coach-nav-item" : ""} ${active === name ? "selected" : ""}`} aria-current={active === name ? "page" : undefined}>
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
          <div className="mobile-form-brand">FORM<span>AI</span></div>
          <div className="breadcrumb">{t("app.breadcrumb")} <span>/</span> <b>{t(activeKey).toLocaleUpperCase(language)}</b></div>
          <div className="top-actions"><span className="date-pill"><CalendarDays size={15}/> {new Intl.DateTimeFormat(locale, { weekday: "short", month: "short", day: "numeric" }).format(new Date())}</span><label className="language-select-wrap"><span className="sr-only">{t("language.label")}</span><select className="language-select" value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label={t("language.label")}><option value="en">EN</option><option value="ka">ქარ</option><option value="de">DE</option></select></label><button className="mobile-profile-shortcut" type="button" onClick={() => setActive("Profile")} aria-label={t("nav.profile")}><UserRound size={18}/></button></div>
        </header>

        <div className={`content ${active === "Home" ? "dashboard-content" : ""} ${active === "AI Coach" ? "coach-content" : ""}`}>
          {active === "Home" ? <DashboardHome
            t={t}
            locale={locale}
            greeting={greeting}
            profileName={profile?.display_name ?? null}
            loading={dashboardLoading}
            caloriesTarget={nutrition?.calories ?? null}
            consumed={consumed}
            macroTargets={{ protein_g: nutrition?.protein_g ?? null, carbs_g: nutrition?.carbs_g ?? null, fat_g: nutrition?.fat_g ?? null }}
            todayWorkout={todayWorkout}
            nextWorkout={nextWorkout}
            weekDays={weekDays}
            completedThisWeek={completedThisWeek}
            weeklyAvailable={weeklySessionsAvailable}
            latestWeight={latestProgress?.weight_kg ?? profile?.current_weight_kg ?? null}
            weightEntries={weightEntries30d}
            water={{ total: waterEntries?.reduce((sum, entry) => sum + Number(entry.amount_ml), 0) ?? null, target: waterTarget, loading: dashboardLoading || waterEntries === null, onUpdated: () => window.dispatchEvent(new Event("formai:data-change")) }}
            onNavigate={setActive}
          /> : <>
            <div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> {t("app.wellness")}</div><h1>{active === "Settings" ? t("nav.settings") : active === "Profile" ? t("nav.profile") : t(nav.find((item) => item.name === active)?.key ?? "nav.home")}</h1><p className="page-subtitle">{active === "Settings" ? t("settings.body") : active === "Profile" ? t("section.profileSubtitle") : t(`section.${active === "AI Coach" ? "coach" : active.toLowerCase()}Subtitle`)}</p></div></div>
            <SectionView section={active} t={t} targets={nutrition} onSettings={() => setActive("Settings")}/>
          </>}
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

function SectionView({ section, t, targets, onSettings }: { section: Section; t: (key: string) => string; targets: NutritionTargets | null; onSettings: () => void }) {
  if (section === "Workout") return <WorkoutSection t={t}/>;
  if (section === "Nutrition") return <NutritionSection t={t} targets={targets}/>;
  if (section === "Progress") return <ProgressSection t={t}/>;
  if (section === "AI Coach") return <CoachSection t={t}/>;
  if (section === "Profile") return <ProfileSection t={t} onSettings={onSettings}/>;
  return <SettingsSection t={t}/>;
}
