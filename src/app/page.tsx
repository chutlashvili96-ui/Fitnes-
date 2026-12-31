"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity, BarChart3, CalendarDays, ChevronDown, Dumbbell, Menu,
  Settings2, Sparkles, Utensils, UserRound,
} from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import type { Language } from "@/lib/i18n";
import { WorkoutSection } from "@/components/sections/workout-section";
import { NutritionSection } from "@/components/sections/nutrition-section";
import { ProgressSection } from "@/components/sections/progress-section";
import { CoachSection } from "@/components/sections/coach-section";
import { SettingsSection } from "@/components/sections/settings-section";
import { ProfileSection } from "@/components/sections/profile-section";
import { TrainingHome } from "@/components/muscle/training-home";

type Section = "Home" | "Workout" | "Nutrition" | "Progress" | "AI Coach" | "Profile" | "Settings";
type DashboardProfile = { display_name: string | null; age: number | null; current_weight_kg: number | null; target_weight_kg: number | null };
type NutritionTargets = { bmr: number | null; tdee: number | null; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; reason: string | null };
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
  const loadProfile = useCallback(() => {
    void fetch("/api/profile").then(async (response) => response.ok ? response.json() as Promise<{ profile: DashboardProfile; nutrition: NutritionTargets }> : null).then((result) => { if (result) { setProfile(result.profile); setNutrition(result.nutrition); } }).catch(() => undefined);
  }, []);
  useEffect(() => {
    loadProfile();
    window.addEventListener("formai:data-change", loadProfile);
    return () => window.removeEventListener("formai:data-change", loadProfile);
  }, [loadProfile]);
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
          <div className="breadcrumb">{t("app.breadcrumb")} <span>/</span> <b>{t(activeKey)}</b></div>
          <div className="top-actions"><span className="date-pill"><CalendarDays size={15}/> {new Intl.DateTimeFormat(locale, { weekday: "short", month: "short", day: "numeric" }).format(new Date())}</span><label className="language-select-wrap"><span className="sr-only">{t("language.label")}</span><select className="language-select" value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label={t("language.label")}><option value="en">EN</option><option value="ka">ქარ</option><option value="de">DE</option></select></label><button className="mobile-profile-shortcut" type="button" onClick={() => setActive("Profile")} aria-label={t("nav.profile")}><UserRound size={18}/></button></div>
        </header>

        <div className={`content ${active === "Home" ? "dashboard-content" : ""} ${active === "AI Coach" ? "coach-content" : ""}`}>
          {active === "Home" ? <TrainingHome
            t={t}
            locale={locale}
            language={language}
            greeting={profile?.display_name ? `${t(greeting)}, ${profile.display_name}` : t(greeting)}
            targets={nutrition}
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
