"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, LoaderCircle } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import type { Language } from "@/lib/i18n";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const field = "onboarding-input";

export default function OnboardingPage() {
  const { language, setLanguage, t } = useLanguage();
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [saved, setSaved] = useState(false);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [step, setStep] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState({ display_name: "", age: "", sex: "prefer_not_to_say", height_cm: "", current_weight_kg: "", target_weight_kg: "", goal: "general_fitness", experience: "beginner", activity_level: "moderate", training_days: "3", training_location: "gym", equipment: "", injuries: "", limitations: "", language, dietary_preferences: "", allergies: "", food_restrictions: "", disliked_foods: "", meals_per_day: "3", consent: false });
  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }
  useEffect(() => { setForm((current) => ({ ...current, language })); }, [language]);
  useEffect(() => {
    let active = true;
    void (async () => {
      if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
        if (active) setAuthChecked(true);
        return;
      }
      try {
        const supabase = createSupabaseBrowserClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (active) { setAuthenticated(Boolean(user)); setAuthChecked(true); }
        if (user) {
          const response = await fetch("/api/profile");
          if (response.ok) {
            const data = await response.json() as { profile: Record<string, unknown>; preferences: Record<string, unknown> | null };
            if (active) {
              const profile = data.profile;
              const preferences = data.preferences ?? {};
              const joined = (value: unknown) => Array.isArray(value) ? value.join(", ") : "";
              setForm((current) => ({
                ...current,
                display_name: String(profile.display_name ?? ""),
                age: String(profile.age ?? ""),
                sex: String(profile.sex ?? "prefer_not_to_say"),
                height_cm: String(profile.height_cm ?? ""),
                current_weight_kg: String(profile.current_weight_kg ?? ""),
                target_weight_kg: String(profile.target_weight_kg ?? ""),
                goal: String(profile.goal ?? "general_fitness"),
                experience: String(profile.experience ?? "beginner"),
                activity_level: String(profile.activity_level ?? "moderate"),
                training_days: String(profile.training_days ?? "3"),
                training_location: String(profile.training_location ?? "gym"),
                equipment: joined(profile.equipment), injuries: joined(profile.injuries), limitations: joined(profile.limitations),
                language: String(preferences.language ?? current.language) as Language,
                dietary_preferences: joined(preferences.dietary_preferences), allergies: joined(preferences.allergies),
                food_restrictions: joined(preferences.food_restrictions), disliked_foods: joined(preferences.disliked_foods),
                meals_per_day: String(preferences.meals_per_day ?? "3"), consent: Boolean(preferences.ai_data_consent_at),
              }));
              if (preferences.language === "en" || preferences.language === "ka" || preferences.language === "de") setLanguage(preferences.language);
            }
          }
        }
      } catch {
        if (active) setAuthChecked(true);
      }
    })();
    return () => { active = false; };
  // Load once: re-running on a language change would overwrite unsaved answers.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function split(value: string) { return value.split(",").map((part) => part.trim()).filter(Boolean); }
  function advanceStep() {
    const currentStep = formRef.current?.querySelector< HTMLFieldSetElement >(`[data-onboarding-step="${step}"]`);
    const requiredFields = currentStep?.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[required]") ?? [];
    for (const input of requiredFields) {
      if (!input.reportValidity()) return;
    }
    setStep((current) => Math.min(2, current + 1));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/profile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...form, equipment: split(form.equipment), injuries: split(form.injuries), limitations: split(form.limitations), dietary_preferences: split(form.dietary_preferences), allergies: split(form.allergies), food_restrictions: split(form.food_restrictions), disliked_foods: split(form.disliked_foods), ai_data_consent: form.consent }) });
      const result = await response.json(); if (!response.ok) { setNeedsSignIn(response.status === 401); const message = response.status === 401 ? t("onboard.signInNeeded") : result.code === "database_migration_missing" ? t("onboard.databaseSetup") : result.code === "supabase_not_configured" ? t("onboard.supabaseSetup") : result.error ?? t("onboard.saveError"); throw new Error(message); } setSaved(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("onboard.saveError")); }
    finally { setBusy(false); }
  }
  const profileForm = saved ? <section className="saved-card"><div className="saved-icon"><Check size={22}/></div><h2>{t("onboard.savedTitle")}</h2><p>{t("onboard.savedBody")}</p><button type="button" className="auth-submit saved-link" onClick={() => location.assign("/")}>{t("onboard.continue")} <ArrowRight size={16}/></button></section> : <form ref={formRef} onSubmit={submit} className="onboarding-form">
    <div className="onboarding-progress" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1}><span style={{ width: `${(step + 1) / 3 * 100}%` }}/></div>
    <p className="onboarding-step-count">{t("onboard.step")} {step + 1} / 3</p>
    <fieldset className="onboarding-step" data-onboarding-step="0" hidden={step !== 0} disabled={step !== 0}>
    <section className="form-section"><div className="form-section-head"><span>01</span><div><h2>{t("onboard.about")}</h2><p>{t("onboard.aboutHint")}</p></div></div><div className="form-grid"><label className="wide">{t("onboard.name")}<input className={field} required maxLength={80} value={form.display_name} onChange={(e) => update("display_name", e.target.value)} placeholder={t("onboard.nameHint")}/></label><label>{t("onboard.age")}<input className={field} required type="number" min="13" max="110" value={form.age} onChange={(e) => update("age", e.target.value)}/></label><label>{t("onboard.sex")}<select className={field} value={form.sex} onChange={(e) => update("sex", e.target.value)}><option value="prefer_not_to_say">{t("onboard.sexPrivate")}</option><option value="female">{t("onboard.female")}</option><option value="male">{t("onboard.male")}</option><option value="intersex">{t("onboard.intersex")}</option></select></label><label>{t("onboard.height")}<input className={field} required type="number" min="80" max="250" value={form.height_cm} onChange={(e) => update("height_cm", e.target.value)}/></label><label>{t("onboard.currentWeight")}<input className={field} required type="number" min="25" max="400" step="0.1" value={form.current_weight_kg} onChange={(e) => update("current_weight_kg", e.target.value)}/></label><label>{t("onboard.targetWeight")}<input className={field} required type="number" min="25" max="400" step="0.1" value={form.target_weight_kg} onChange={(e) => update("target_weight_kg", e.target.value)}/></label></div></section>
    </fieldset>
    <fieldset className="onboarding-step" data-onboarding-step="1" hidden={step !== 1} disabled={step !== 1}>
    <section className="form-section"><div className="form-section-head"><span>02</span><div><h2>{t("onboard.training")}</h2><p>{t("onboard.trainingHint")}</p></div></div><div className="form-grid"><label className="wide">{t("onboard.goal")}<select className={field} value={form.goal} onChange={(e) => update("goal", e.target.value)}><option value="fat_loss">{t("onboard.fatLoss")}</option><option value="muscle_gain">{t("onboard.muscleGain")}</option><option value="recomposition">{t("onboard.recomp")}</option><option value="weight_maintenance">{t("onboard.maintenance")}</option><option value="general_fitness">{t("onboard.generalFitness")}</option><option value="strength">{t("onboard.strength")}</option></select></label><label>{t("onboard.experience")}<select className={field} value={form.experience} onChange={(e) => update("experience", e.target.value)}><option value="beginner">{t("onboard.beginner")}</option><option value="intermediate">{t("onboard.intermediate")}</option><option value="advanced">{t("onboard.advanced")}</option></select></label><label>{t("onboard.activityLevel")}<select className={field} value={form.activity_level} onChange={(e) => update("activity_level", e.target.value)}><option value="sedentary">{t("onboard.sedentary")}</option><option value="light">{t("onboard.light")}</option><option value="moderate">{t("onboard.moderate")}</option><option value="active">{t("onboard.active")}</option><option value="very_active">{t("onboard.veryActive")}</option></select></label><label>{t("onboard.days")}<select className={field} value={form.training_days} onChange={(e) => update("training_days", e.target.value)}>{[1,2,3,4,5,6,7].map((day) => <option key={day} value={day}>{day} {t("onboard.day")}</option>)}</select></label><label>{t("onboard.location")}<select className={field} value={form.training_location} onChange={(e) => update("training_location", e.target.value)}><option value="gym">{t("onboard.gym")}</option><option value="home">{t("onboard.home")}</option><option value="both">{t("onboard.both")}</option></select></label><label>{t("onboard.equipment")}<input className={field} value={form.equipment} onChange={(e) => update("equipment", e.target.value)} placeholder={t("onboard.equipmentHint")}/></label><label className="wide">{t("onboard.injuries")}<input className={field} value={form.injuries} onChange={(e) => update("injuries", e.target.value)} placeholder={t("onboard.injuriesHint")}/></label><label className="wide">{t("onboard.restrictions")}<input className={field} value={form.limitations} onChange={(e) => update("limitations", e.target.value)} placeholder={t("onboard.optional")}/></label></div></section>
    </fieldset>
    <fieldset className="onboarding-step" data-onboarding-step="2" hidden={step !== 2} disabled={step !== 2}>
    <section className="form-section"><div className="form-section-head"><span>03</span><div><h2>{t("onboard.foodLanguage")}</h2><p>{t("onboard.foodHint")}</p></div></div><div className="form-grid"><label>{t("language.label")}<select className={field} value={form.language} onChange={(e) => { const next = e.target.value as Language; update("language", next); setLanguage(next); }}><option value="en">{t("language.en")}</option><option value="ka">{t("language.ka")}</option><option value="de">{t("language.de")}</option></select></label><label>{t("onboard.meals")}<select className={field} value={form.meals_per_day} onChange={(e) => update("meals_per_day", e.target.value)}>{[1,2,3,4,5,6,7,8].map((n) => <option key={n} value={n}>{n} {t("onboard.meal")}</option>)}</select></label><label className="wide">{t("onboard.diet")}<input className={field} value={form.dietary_preferences} onChange={(e) => update("dietary_preferences", e.target.value)} placeholder={t("onboard.dietHint")}/></label><label>{t("onboard.allergies")}<input className={field} value={form.allergies} onChange={(e) => update("allergies", e.target.value)} placeholder={t("onboard.optional")}/></label><label>{t("onboard.avoid")}<input className={field} value={form.disliked_foods} onChange={(e) => update("disliked_foods", e.target.value)} placeholder={t("onboard.optional")}/></label><label className="wide">{t("onboard.otherFood")}<input className={field} value={form.food_restrictions} onChange={(e) => update("food_restrictions", e.target.value)} placeholder={t("onboard.optional")}/></label></div></section>
    <section className="consent-box"><label className="consent-label"><input type="checkbox" checked={form.consent} onChange={(e) => update("consent", e.target.checked)}/><span><strong>{t("onboard.consentTitle")}</strong><small>{t("onboard.consentBody")}</small></span></label></section>
    </fieldset>
    {error && <div className="auth-error" role="alert">{error}{needsSignIn && <> <Link href="/login">{t("onboard.loginLink")}</Link></>}</div>}
    <div className="onboarding-actions">{step > 0 && <button className="secondary-button" type="button" onClick={() => setStep((current) => Math.max(0, current - 1))}><ArrowLeft size={16}/>{t("onboard.previous")}</button>}{step < 2 ? <button className="auth-submit onboarding-submit" type="button" onClick={advanceStep}>{t("onboard.next")}<ArrowRight size={16}/></button> : <button className="auth-submit onboarding-submit" type="submit" disabled={busy || !form.consent}>{busy ? <LoaderCircle className="spin" size={16}/> : t("onboard.save")}<ArrowRight size={16}/></button>}</div>
    <p className="form-disclaimer">{t("onboard.disclaimer")}</p>
  </form>;
  return <main className="onboarding-page"><header className="onboarding-top"><Link href="/" className="auth-back"><ArrowLeft size={16}/> FORM AI</Link><div className="step-label">{authenticated && <button type="button" className="secondary-button" onClick={() => void createSupabaseBrowserClient().auth.signOut().then(() => location.assign("/login"))}>{t("settings.signOut")}</button>}<span>{t("onboard.profile")}</span><i/></div></header><div className="onboarding-wrap"><div className="onboarding-intro"><div className="eyebrow"><span className="eyebrow-dot"/> {t("onboard.eyebrow")}</div><h1>{t("onboard.title")}</h1><p>{t("onboard.intro")}</p></div>{!authChecked ? <div className="auth-gate"><LoaderCircle size={20} className="spin"/><span>{t("onboard.checkingSession")}</span></div> : !authenticated ? <section className="auth-gate"><div className="saved-icon"><ArrowLeft size={20}/></div><h2>{t("onboard.loginGateTitle")}</h2><p>{t("onboard.loginGateBody")}</p><Link href="/login?next=%2Fonboarding" className="auth-submit saved-link">{t("onboard.loginGateButton")} <ArrowRight size={16}/></Link></section> : profileForm}</div></main>;
}
