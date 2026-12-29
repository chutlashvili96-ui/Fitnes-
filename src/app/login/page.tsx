"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, LoaderCircle } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export default function LoginPage() {
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const supabase = createSupabaseBrowserClient();
      if (mode === "signup") {
        const { error: authError } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/` } });
        if (authError) throw authError;
        setMessage("Check your inbox for a confirmation link to finish creating your account.");
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/login` });
        if (authError) throw authError;
        setMessage("If an account exists for that email, a recovery link is on its way.");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        location.assign("/");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  }

  const heading = mode === "signup" ? "Make space for you." : mode === "reset" ? "Let’s get you back." : "Welcome back.";
  return <main className="auth-page"><Link className="auth-back" href="/"><ArrowLeft size={16}/> Back to FORM AI</Link><section className="auth-card"><div className="brand auth-brand"><span className="brand-mark">f.</span><span>FORM<span className="brand-ai">AI</span></span></div><div className="auth-eyebrow"><span className="eyebrow-dot"/> YOUR SPACE, YOUR PACE</div><h1>{heading}</h1><p className="auth-subtitle">{mode === "signup" ? "Create a private space for your training and wellbeing." : mode === "reset" ? "Enter your email and we’ll send you a secure recovery link." : "Sign in to pick up where you left off."}</p>
    <form onSubmit={submit} className="auth-form"><label>Email address<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com"/></label>{mode !== "reset" && <label>Password<input required minLength={8} type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters"/></label>}{mode === "signin" && <button type="button" className="forgot-link" onClick={() => { setMode("reset"); setError(""); setMessage(""); }}>Forgot password?</button>}{error && <div className="auth-error">{error}</div>}{message && <div className="auth-message"><Check size={15}/>{message}</div>}<button className="auth-submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16}/> : mode === "reset" ? "Send recovery link" : mode === "signup" ? "Create account" : "Sign in"}<ArrowRight size={16}/></button></form>
    <div className="auth-switch">{mode === "signin" ? <>New to FORM AI? <button onClick={() => { setMode("signup"); setError(""); setMessage(""); }}>Create an account</button></> : <button onClick={() => { setMode("signin"); setError(""); setMessage(""); }}>Return to sign in</button>}</div><p className="auth-privacy">Your health details stay private and are only used to support your experience.</p></section><span className="auth-foot">FORM AI <i>·</i> Built around you</span></main>;
}
