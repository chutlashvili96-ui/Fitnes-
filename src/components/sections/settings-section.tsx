"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LoaderCircle, LogOut, Moon, ShieldCheck, Sun, UserRound } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { useLanguage } from "@/components/language-provider";
import type { Language } from "@/lib/i18n";
import type { Theme } from "@/components/language-provider";

export function SettingsSection({ t }: { t: (key: string) => string }) {
  const { language, setLanguage, theme, setTheme } = useLanguage();
  const [email, setEmail] = useState(""); const [consented, setConsented] = useState(false); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void fetch("/api/settings").then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(); return data; })
      .then((data) => { if (active) { setEmail(data.email); setConsented(Boolean(data.preferences?.ai_data_consent_at)); } })
      .catch(() => { if (active) setError(t("settings.loadError")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [t]);
  async function changeConsent(next: boolean) {
    setBusy(true); setError("");
    try { const response = await fetch("/api/settings", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ ai_data_consent: next }) }); if (!response.ok) throw new Error(); setConsented(next); }
    catch { setError(t("settings.saveError")); }
    finally { setBusy(false); }
  }
  async function changeTheme(next: Theme) {
    setTheme(next); setError("");
    try { const response = await fetch("/api/settings", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ theme: next }) }); if (!response.ok) throw new Error(); }
    catch { setError(t("settings.saveError")); }
  }
  async function signOut() {
    setBusy(true); setError("");
    try { const supabase = createSupabaseBrowserClient(); const { error: signOutError } = await supabase.auth.signOut(); if (signOutError) throw signOutError; location.assign("/login"); }
    catch { setError(t("settings.signOutError")); setBusy(false); }
  }

  return <div className="settings-page"><div className="records-heading"><div><div className="feature-label"><ShieldCheck size={15}/>{t("settings.label")}</div><h2>{t("settings.title")}</h2><p>{t("settings.body")}</p></div></div>
    <section className="settings-card"><div className="settings-card-icon"><UserRound size={18}/></div><div className="settings-card-content"><h3>{t("settings.account")}</h3><p>{loading ? t("common.loading") : email || t("settings.noEmail")}</p></div><Link href="/onboarding" className="secondary-button">{t("settings.editProfile")}</Link></section>
    <section className="settings-card"><div className="settings-card-icon"><span>文</span></div><div className="settings-card-content"><h3>{t("language.label")}</h3><p>{t("settings.languageBody")}</p></div><select className="language-select" value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label={t("language.label")}><option value="en">{t("language.en")}</option><option value="ka">{t("language.ka")}</option><option value="de">{t("language.de")}</option></select></section>
    <section className="settings-card"><div className="settings-card-icon">{theme === "dark" ? <Moon size={18}/> : <Sun size={18}/>}</div><div className="settings-card-content"><h3>{t("settings.theme")}</h3><p>{t("settings.themeBody")}</p></div><select className="language-select" value={theme} onChange={(event) => void changeTheme(event.target.value as Theme)} aria-label={t("settings.theme")}><option value="system">{t("settings.system")}</option><option value="light">{t("settings.light")}</option><option value="dark">{t("settings.dark")}</option></select></section>
    <section className="settings-card"><div className="settings-card-icon"><ShieldCheck size={18}/></div><div className="settings-card-content"><h3>{t("settings.aiConsent")}</h3><p>{consented ? t("settings.aiEnabled") : t("settings.aiDisabled")}</p></div><button className={`toggle-button ${consented ? "on" : ""}`} role="switch" aria-checked={consented} disabled={busy || loading} onClick={() => void changeConsent(!consented)}><span/></button></section>
    {error && <p className="form-error">{error}</p>}
    <button className="signout-button" disabled={busy} onClick={() => void signOut()}>{busy ? <LoaderCircle className="spin" size={16}/> : <LogOut size={16}/>} {t("settings.signOut")}</button>
  </div>;
}
