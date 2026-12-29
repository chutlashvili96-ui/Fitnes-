"use client";

import { useEffect, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowRight, BarChart3, Bell, CalendarDays,
  Check, ChevronDown, CircleHelp, Clock3, Dumbbell, Flame, Leaf,
  Menu, Plus, Settings2, Sparkles, Target, Utensils, Weight, X,
} from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import type { Language } from "@/lib/i18n";

type Section = "Home" | "Workout" | "Nutrition" | "Progress" | "AI Coach";
type DashboardProfile = { display_name: string | null; age: number | null; current_weight_kg: number | null; target_weight_kg: number | null };
type NutritionTargets = { bmr: number | null; tdee: number | null; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; reason: string | null };
const nav: { name: Section; key: string; icon: typeof Activity }[] = [
  { name: "Home", key: "nav.home", icon: Activity }, { name: "Workout", key: "nav.workout", icon: Dumbbell },
  { name: "Nutrition", key: "nav.nutrition", icon: Utensils }, { name: "Progress", key: "nav.progress", icon: BarChart3 },
  { name: "AI Coach", key: "nav.coach", icon: Sparkles },
];

export default function HomePage() {
  const [active, setActive] = useState<Section>("Home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const { language, setLanguage, t } = useLanguage();
  const [profile, setProfile] = useState<DashboardProfile | null>(null);
  const [nutrition, setNutrition] = useState<NutritionTargets | null>(null);
  useEffect(() => {
    let activeRequest = true;
    void fetch("/api/profile").then(async (response) => {
      if (!response.ok) return null;
      return response.json() as Promise<{ profile: DashboardProfile; nutrition: NutritionTargets }>;
    }).then((result) => {
      if (activeRequest && result) { setProfile(result.profile); setNutrition(result.nutrition); }
    }).catch(() => undefined);
    return () => { activeRequest = false; };
  }, []);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "home.morning" : hour < 18 ? "home.afternoon" : "home.evening";
  const title = active === "Home" ? profile?.display_name ? `${t(greeting)}, ${profile.display_name}.` : t("home.title") : t(nav.find((item) => item.name === active)?.key ?? "nav.home");
  const subtitle = active === "Home" ? t("home.subtitle") : t(`section.${active === "AI Coach" ? "coach" : active.toLowerCase()}Subtitle`);
  const locale = language === "ka" ? "ka-GE" : language === "de" ? "de-DE" : "en";
  const number = (value: number | null | undefined) => value === null || value === undefined ? "—" : new Intl.NumberFormat(locale).format(Math.round(value));

  function action(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3200);
  }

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
          <button className="nav-item" onClick={() => action(t("setup.empty"))}><Settings2 size={18} strokeWidth={1.8}/><span>{t("nav.settings")}</span></button>
          <div className="profile-chip"><div className="avatar">{profile?.display_name?.slice(0, 1).toLocaleUpperCase() ?? "F"}</div><div className="profile-copy"><strong>{profile?.display_name ?? t("app.profile")}</strong><span>{t("app.personal")}</span></div><ChevronDown size={15}/></div>
        </div>
      </aside>

      {menuOpen && <button className="mobile-scrim" aria-label={t("app.close")} onClick={() => setMenuOpen(false)} />}
      <section className="main-panel">
        <header className="topbar">
          <button className="mobile-menu icon-button" aria-label={t("app.openMenu")} onClick={() => setMenuOpen(true)}><Menu size={20}/></button>
          <div className="breadcrumb">{t("app.breadcrumb")} <span>/</span> <b>{t(nav.find((item) => item.name === active)?.key ?? "nav.home").toLocaleUpperCase(language)}</b></div>
          <div className="top-actions"><span className="date-pill"><CalendarDays size={15}/> {new Intl.DateTimeFormat(locale, { weekday: "short", month: "short", day: "numeric" }).format(new Date())}</span><label className="language-select-wrap"><span className="sr-only">{t("language.label")}</span><select className="language-select" value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label={t("language.label")}><option value="en">EN</option><option value="ka">ქარ</option><option value="de">DE</option></select></label><button className="icon-button notification" aria-label={t("app.today")} onClick={() => action(t("home.todayDone"))}><Bell size={18}/><i/></button></div>
        </header>

        <div className="content">
          <div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> {t("app.wellness")}</div><h1>{title}</h1><p className="page-subtitle">{subtitle}</p>{profile && <div className="profile-summary"><Weight size={14}/><span>{t("home.currentWeight")}: <b>{number(profile.current_weight_kg)} kg</b></span><i>·</i><span>{t("home.targetWeight")}: <b>{number(profile.target_weight_kg)} kg</b></span></div>}</div><button className="profile-setup" onClick={() => location.assign("/onboarding")}><span className="setup-icon"><Plus size={16}/></span> {profile ? t("home.editProfile") : t("home.setupProfile")} <ArrowRight size={15}/></button></div>

          {active === "Home" ? <>
            <div className="overview-heading"><div><h2>{t("home.glance")}</h2><p>{t("home.targets")}</p></div><button className="quiet-link" onClick={() => setActive("Progress")}>{t("home.viewProgress")} <ArrowRight size={15}/></button></div>
            <div className="metric-grid">
              <article className="metric-card calorie-card"><div className="metric-head"><span>{t("home.energy")}</span><span className="metric-icon"><Flame size={16}/></span></div><div className="metric-empty"><div className="ring"><div className="ring-center"><Flame size={21}/></div></div><div><strong>{number(nutrition?.calories)} <small>kcal</small></strong><p>{nutrition?.calories ? t("home.estimatedTarget") : t(nutrition?.reason === "adult_profile_required" ? "home.adultTargetNotice" : nutrition?.reason ? "home.moreDetails" : "home.setTarget")}</p></div></div>{nutrition?.calories && <><div className="calorie-details"><span>{t("home.bmr")} <b>{number(nutrition.bmr)}</b></span><span>{t("home.tdeeEstimate")} <b>{number(nutrition.tdee)}</b></span></div><p className="calorie-note">{t("home.estimateNote")}</p></>}<div className="metric-foot"><span>{t("home.consumed")} <b>—</b></span><span>{t("home.goal")} <b>{number(nutrition?.calories)}</b></span></div></article>
              <article className="metric-card"><div className="metric-head"><span>{t("home.macros")}</span><span className="metric-icon"><Leaf size={16}/></span></div><div className="macro-list"><Macro label={t("home.protein")} color="green" hint={t("home.macroHint")} target={nutrition?.protein_g} format={number}/><Macro label={t("home.carbs")} color="yellow" hint={t("home.macroHint")} target={nutrition?.carbs_g} format={number}/><Macro label={t("home.fat")} color="orange" hint={t("home.macroHint")} target={nutrition?.fat_g} format={number}/></div><button className="card-link" onClick={() => setActive("Nutrition")}>{t("home.openNutrition")} <ArrowRight size={14}/></button></article>
              <article className="metric-card activity-card"><div className="metric-head"><span>{t("home.activity")}</span><span className="metric-icon"><Activity size={16}/></span></div><div className="activity-empty"><div className="activity-glyph"><Activity size={23}/></div><strong>{t("home.makeToday")}</strong><p>{t("home.movement")}<br/>{t("home.smallStep")}</p></div><button className="card-link" onClick={() => action(t("home.activityNext"))}>{t("home.logActivity")} <ArrowRight size={14}/></button></article>
            </div>

            <div className="lower-grid">
              <article className="feature-card workout-feature"><div className="feature-top"><div><div className="feature-label"><Dumbbell size={15}/> {t("home.training")}</div><h3>{t("home.nextSession")}</h3></div><span className="feature-ornament"><Activity size={39}/></span></div><div className="empty-divider"/><div className="inline-empty"><div className="empty-symbol"><CalendarDays size={19}/></div><div><strong>{t("home.nonePlanned")}</strong><p>{t("home.buildRoutine")}</p></div></div><button className="primary-button" onClick={() => setActive("Workout")}>{t("home.exploreWorkouts")} <ArrowRight size={16}/></button></article>
              <article className="feature-card progress-feature"><div className="feature-top"><div><div className="feature-label"><Target size={15}/> {t("home.journey")}</div><h3>{t("home.progressOverTime")}</h3></div><div className="trend-badge"><ArrowDownRight size={15}/> {t("home.yourPace")}</div></div><div className="chart-empty"><div className="chart-lines"><span/><span/><span/><span/></div><div className="chart-center"><div className="chart-graphic"><BarChart3 size={23}/></div><strong>{t("home.storyStarts")}</strong><p>{t("home.addCheckin")}</p></div></div><button className="card-link" onClick={() => setActive("Progress")}>{t("home.goProgress")} <ArrowRight size={14}/></button></article>
            </div>

            <div className="bottom-note"><span className="note-spark"><Sparkles size={16}/></span><div><strong>{t("home.smallSteps")}</strong><p>{t("home.ecosystem")}</p></div><button onClick={() => setActive("AI Coach")} aria-label={t("nav.coach")}><ArrowRight size={17}/></button></div>
          </> : <SectionView section={active} onAction={action} t={t}/>}
          <footer className="footer"><span>FORM AI <i>·</i> {t("app.footer")}</span><button onClick={() => action(t("home.supportNext"))}><CircleHelp size={14}/> {t("app.help")}</button></footer>
        </div>
      </section>
      {notice && <div className="toast"><Check size={16}/>{notice}<button onClick={() => setNotice("")} aria-label={t("app.dismiss")}><X size={15}/></button></div>}
    </main>
  );
}

function Macro({ label, color, hint, target, format }: { label: string; color: string; hint: string; target?: number | null; format: (value: number | null | undefined) => string }) {
  return <div className="macro-row"><div className="macro-label"><span className={`macro-dot ${color}`}/><span>{label}</span><b>{format(target)} <small>g</small></b></div><div className="macro-track"><span className={color}/></div><div className="macro-hint">{hint}</div></div>;
}

function SectionView({ section, onAction, t }: { section: Section; onAction: (message: string) => void; t: (key: string) => string }) {
  const configs: Record<Exclude<Section, "Home">, { icon: typeof Activity; label: string; headline: string; body: string; button: string }> = {
    Workout: { icon: Dumbbell, label: t("workout.label"), headline: t("workout.headline"), body: t("workout.body"), button: t("workout.button") },
    Nutrition: { icon: Utensils, label: t("nutrition.label"), headline: t("nutrition.headline"), body: t("nutrition.body"), button: t("nutrition.button") },
    Progress: { icon: BarChart3, label: t("progress.label"), headline: t("progress.headline"), body: t("progress.body"), button: t("progress.button") },
    "AI Coach": { icon: Sparkles, label: t("coach.label"), headline: t("coach.headline"), body: t("coach.body"), button: t("coach.button") },
  };
  const config = configs[section as Exclude<Section, "Home">]; const Icon = config.icon;
  return <div className="section-page"><div className="section-card"><div className="section-visual"><div className="section-orbit orbit-one"/><div className="section-orbit orbit-two"/><div className="section-icon"><Icon size={29}/></div><div className="orbit-dot dot-one"/><div className="orbit-dot dot-two"/><div className="orbit-dot dot-three"/></div><div className="feature-label section-label"><span className="eyebrow-dot"/>{config.label}</div><h2>{config.headline}</h2><p>{config.body}</p><button className="primary-button" onClick={() => onAction(t("coach.setupNotice"))}>{config.button}<ArrowRight size={16}/></button><div className="privacy-note"><Check size={14}/> {t("coach.privacy")}</div></div><div className="section-side"><div className="side-symbol"><Clock3 size={17}/></div><strong>{t("coach.realLife")}</strong><p>{t("coach.realBody")}</p><div className="side-line"/><span>{t("coach.tagline")}</span></div></div>;
}
