"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, LoaderCircle } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { useLanguage } from "@/components/language-provider";
import type { Language } from "@/lib/i18n";

export default function LoginPage() {
  const { language, setLanguage, t } = useLanguage();
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (new URLSearchParams(location.search).has("auth_error")) setError(t("login.confirmationFailed"));
  }, [t]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const supabase = createSupabaseBrowserClient();
      const requestedNext = new URLSearchParams(location.search).get("next") ?? "/";
      const next = requestedNext.startsWith("/") && !requestedNext.startsWith("//") ? requestedNext : "/";
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next === "/" ? "/onboarding" : next)}` } });
        if (authError) throw authError;
        if (data.session) { location.assign(next === "/" ? "/onboarding" : next); return; }
        setMessage(t("login.confirm"));
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/login` });
        if (authError) throw authError;
        setMessage(t("login.resetSent"));
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        location.assign(next);
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      if (/supabase is not configured/i.test(message)) setError(t("login.notConfigured"));
      else if (/email not confirmed/i.test(message)) setError(t("login.emailNotConfirmed"));
      else if (/invalid login credentials/i.test(message)) setError(t("login.invalidCredentials"));
      else if (/already registered/i.test(message)) setError(t("login.alreadyRegistered"));
      else setError(message || t("login.genericError"));
    } finally { setBusy(false); }
  }

  const heading = mode === "signup" ? t("login.signupTitle") : mode === "reset" ? t("login.resetTitle") : t("login.signinTitle");
  const body = mode === "signup" ? t("login.signupBody") : mode === "reset" ? t("login.resetBody") : t("login.signinBody");
  return <main className="auth-page"><header className="auth-page-top"><Link className="auth-back" href="/"><ArrowLeft size={16}/> {t("login.back")}</Link><label className="auth-language"><span>{t("language.label")}</span><select value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label={t("language.label")}><option value="en">{t("language.en")}</option><option value="ka">{t("language.ka")}</option><option value="de">{t("language.de")}</option></select></label></header><section className="auth-card"><div className="brand auth-brand"><span className="brand-mark">f.</span><span>FORM<span className="brand-ai">AI</span></span></div><div className="auth-eyebrow"><span className="eyebrow-dot"/> {t("login.eyebrow")}</div><h1>{heading}</h1><p className="auth-subtitle">{body}</p>
    <form onSubmit={submit} className="auth-form"><label>{t("login.email")}<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t("login.emailHint")}/></label>{mode !== "reset" && <label>{t("login.password")}<input required minLength={8} type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t("login.passwordHint")}/></label>}{mode === "signin" && <button type="button" className="forgot-link" onClick={() => { setMode("reset"); setError(""); setMessage(""); }}>{t("login.forgot")}</button>}{error && <div className="auth-error">{error}</div>}{message && <div className="auth-message"><Check size={15}/>{message}</div>}<button className="auth-submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16}/> : mode === "reset" ? t("login.sendReset") : mode === "signup" ? t("login.signup") : t("login.signin")}<ArrowRight size={16}/></button></form>
    <div className="auth-switch">{mode === "signin" ? <>{t("login.new")} <button onClick={() => { setMode("signup"); setError(""); setMessage(""); }}>{t("login.signup")}</button></> : <button onClick={() => { setMode("signin"); setError(""); setMessage(""); }}>{t("login.return")}</button>}</div><p className="auth-privacy">{t("login.privacy")}</p></section><span className="auth-foot">FORM AI <i>·</i> {t("app.footer")}</span></main>;
}
