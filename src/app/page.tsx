"use client";

import { useState } from "react";
import {
  Activity, ArrowDownRight, ArrowRight, BarChart3, Bell, CalendarDays,
  Check, ChevronDown, CircleHelp, Clock3, Dumbbell, Flame, Leaf,
  Menu, MessageCircle, Plus, Settings2, Sparkles, Target, Utensils,
  Weight, X,
} from "lucide-react";

type Section = "Home" | "Workout" | "Nutrition" | "Progress" | "AI Coach";
const nav: { name: Section; icon: typeof Activity }[] = [
  { name: "Home", icon: Activity }, { name: "Workout", icon: Dumbbell },
  { name: "Nutrition", icon: Utensils }, { name: "Progress", icon: BarChart3 },
  { name: "AI Coach", icon: Sparkles },
];

export default function HomePage() {
  const [active, setActive] = useState<Section>("Home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const title = active === "Home" ? "Your day, in form." : active;
  const subtitle = active === "Home" ? "A little intention goes a long way." : sectionCopy[active];

  function action(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3200);
  }

  return (
    <main className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand"><span className="brand-mark">f.</span><span>FORM<span className="brand-ai">AI</span></span></div>
        <div className="workspace-label">YOUR SPACE</div>
        <nav className="primary-nav" aria-label="Main navigation">
          {nav.map(({ name, icon: Icon }) => <button key={name} onClick={() => { setActive(name); setMenuOpen(false); }} className={`nav-item ${active === name ? "selected" : ""}`}>
            <Icon size={18} strokeWidth={1.8} /><span>{name}</span>{name === "AI Coach" && <span className="nav-new">AI</span>}
          </button>)}
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-item" onClick={() => action("Settings will be available after your profile is connected.")}><Settings2 size={18} strokeWidth={1.8}/><span>Settings</span></button>
          <div className="profile-chip"><div className="avatar">F</div><div className="profile-copy"><strong>Your profile</strong><span>Personal space</span></div><ChevronDown size={15}/></div>
        </div>
      </aside>

      {menuOpen && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
      <section className="main-panel">
        <header className="topbar">
          <button className="mobile-menu icon-button" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Menu size={20}/></button>
          <div className="breadcrumb">YOUR SPACE <span>/</span> <b>{active.toUpperCase()}</b></div>
          <div className="top-actions"><span className="date-pill"><CalendarDays size={15}/> {new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric" }).format(new Date())}</span><button className="icon-button notification" aria-label="Notifications" onClick={() => action("You’re all caught up.")}><Bell size={18}/><i/></button></div>
        </header>

        <div className="content">
          <div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> YOUR PERSONAL WELLNESS SPACE</div><h1>{title}</h1><p className="page-subtitle">{subtitle}</p></div><button className="profile-setup" onClick={() => location.assign("/onboarding")}><span className="setup-icon"><Plus size={16}/></span> Set up your profile <ArrowRight size={15}/></button></div>

          {active === "Home" ? <>
            <div className="overview-heading"><div><h2>Today at a glance</h2><p>Your personal targets will appear here once your profile is ready.</p></div><button className="quiet-link" onClick={() => setActive("Progress")}>View progress <ArrowRight size={15}/></button></div>
            <div className="metric-grid">
              <article className="metric-card calorie-card"><div className="metric-head"><span>ENERGY</span><span className="metric-icon"><Flame size={16}/></span></div><div className="metric-empty"><div className="ring"><div className="ring-center"><Flame size={21}/></div></div><div><strong>— <small>kcal</small></strong><p>Set your daily target</p></div></div><div className="metric-foot"><span>Consumed <b>—</b></span><span>Goal <b>—</b></span></div></article>
              <article className="metric-card"><div className="metric-head"><span>MACROS</span><span className="metric-icon"><Leaf size={16}/></span></div><div className="macro-list"><Macro label="Protein" color="green"/><Macro label="Carbs" color="yellow"/><Macro label="Fat" color="orange"/></div><button className="card-link" onClick={() => setActive("Nutrition")}>Open nutrition <ArrowRight size={14}/></button></article>
              <article className="metric-card activity-card"><div className="metric-head"><span>ACTIVITY</span><span className="metric-icon"><Activity size={16}/></span></div><div className="activity-empty"><div className="activity-glyph"><Activity size={23}/></div><strong>Make today count</strong><p>Your movement adds up.<br/>Start with one small step.</p></div><button className="card-link" onClick={() => action("Activity tracking will connect to your daily log.")}>Log activity <ArrowRight size={14}/></button></article>
            </div>

            <div className="lower-grid">
              <article className="feature-card workout-feature"><div className="feature-top"><div><div className="feature-label"><Dumbbell size={15}/> TRAINING</div><h3>Your next session</h3></div><span className="feature-ornament"><Activity size={39}/></span></div><div className="empty-divider"/><div className="inline-empty"><div className="empty-symbol"><CalendarDays size={19}/></div><div><strong>No session planned yet</strong><p>Build a routine around your goals and schedule.</p></div></div><button className="primary-button" onClick={() => setActive("Workout")}>Explore workouts <ArrowRight size={16}/></button></article>
              <article className="feature-card progress-feature"><div className="feature-top"><div><div className="feature-label"><Target size={15}/> YOUR JOURNEY</div><h3>Progress, over time</h3></div><div className="trend-badge"><ArrowDownRight size={15}/> YOUR PACE</div></div><div className="chart-empty"><div className="chart-lines"><span/><span/><span/><span/></div><div className="chart-center"><div className="chart-graphic"><BarChart3 size={23}/></div><strong>Your story starts here</strong><p>Add a first check-in to see your progress.</p></div></div><button className="card-link" onClick={() => setActive("Progress")}>Go to progress <ArrowRight size={14}/></button></article>
            </div>

            <div className="bottom-note"><span className="note-spark"><Sparkles size={16}/></span><div><strong>Small steps. Strong foundations.</strong><p>FORM AI brings your training, nutrition, and progress into one thoughtful space.</p></div><button onClick={() => setActive("AI Coach")} aria-label="Meet your AI coach"><ArrowRight size={17}/></button></div>
          </> : <SectionView section={active} onAction={action}/>}
          <footer className="footer"><span>FORM AI <i>·</i> Built around you</span><button onClick={() => action("Support resources will appear here.")}><CircleHelp size={14}/> Help & support</button></footer>
        </div>
      </section>
      {notice && <div className="toast"><Check size={16}/>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15}/></button></div>}
    </main>
  );
}

function Macro({ label, color }: { label: string; color: string }) {
  return <div className="macro-row"><div className="macro-label"><span className={`macro-dot ${color}`}/><span>{label}</span><b>— <small>g</small></b></div><div className="macro-track"><span className={color}/></div><div className="macro-hint">Set up nutrition to see your target</div></div>;
}

const sectionCopy: Record<Section, string> = {
  Home: "A little intention goes a long way.", Workout: "A training plan that moves with you.", Nutrition: "Nourishment, made a little simpler.", Progress: "Notice what your consistency creates.", "AI Coach": "A thoughtful guide for your next step.",
};

function SectionView({ section, onAction }: { section: Section; onAction: (message: string) => void }) {
  const configs: Record<Exclude<Section, "Home">, { icon: typeof Activity; label: string; headline: string; body: string; button: string }> = {
    Workout: { icon: Dumbbell, label: "YOUR TRAINING", headline: "A plan built around you.", body: "Tell FORM AI about your goals, experience, schedule, and equipment to get started with a training plan that fits your life.", button: "Set up your training profile" },
    Nutrition: { icon: Utensils, label: "YOUR NUTRITION", headline: "Find your everyday rhythm.", body: "Your nutrition space will bring daily targets, meal notes, and food insights together, based on the details you choose to share.", button: "Set up nutrition preferences" },
    Progress: { icon: BarChart3, label: "YOUR PROGRESS", headline: "Every check-in is a step forward.", body: "Keep weight, measurements, and training milestones in one private timeline. Your charts will appear as you add your own entries.", button: "Add your first check-in" },
    "AI Coach": { icon: Sparkles, label: "FORM AI COACH", headline: "Let’s figure out your next step.", body: "Your coach will use the profile and activity you choose to share. Set up your goals first for advice that is personal and grounded in your data.", button: "Start with your profile" },
  };
  const config = configs[section as Exclude<Section, "Home">]; const Icon = config.icon;
  return <div className="section-page"><div className="section-card"><div className="section-visual"><div className="section-orbit orbit-one"/><div className="section-orbit orbit-two"/><div className="section-icon"><Icon size={29}/></div><div className="orbit-dot dot-one"/><div className="orbit-dot dot-two"/><div className="orbit-dot dot-three"/></div><div className="feature-label section-label"><span className="eyebrow-dot"/>{config.label}</div><h2>{config.headline}</h2><p>{config.body}</p><button className="primary-button" onClick={() => onAction("Profile setup is being prepared. Your information will stay private.")}>{config.button}<ArrowRight size={16}/></button><div className="privacy-note"><Check size={14}/> Your health information belongs to you.</div></div><div className="section-side"><div className="side-symbol"><Clock3 size={17}/></div><strong>Made for real life</strong><p>Build consistency at your own pace. FORM AI is here to support the process, one day at a time.</p><div className="side-line"/><span>YOUR SPACE, YOUR PACE</span></div></div>;
}
