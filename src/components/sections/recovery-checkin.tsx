"use client";

import { FormEvent, useEffect, useState } from "react";
import { HeartPulse, LoaderCircle, Moon } from "lucide-react";
import { localDateString } from "@/lib/local-date";

type RecoveryEntry = { id: string; logged_on: string; fatigue: number; soreness: number; sleep_hours: number | null; pain_reported: boolean; notes: string | null };

export function RecoveryCheckIn({ t }: { t: (key: string) => string }) {
  const [fatigue, setFatigue] = useState("5"); const [soreness, setSoreness] = useState("3"); const [sleep, setSleep] = useState("");
  const [pain, setPain] = useState(false); const [notes, setNotes] = useState(""); const [entry, setEntry] = useState<RecoveryEntry | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [saved, setSaved] = useState(false);
  useEffect(() => { let active = true; void fetch("/api/recovery").then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error); return data; }).then((data) => { if (!active) return; const today = data.entries.find((item: RecoveryEntry) => item.logged_on === localDateString()); if (today) { setEntry(today); setFatigue(String(today.fatigue)); setSoreness(String(today.soreness)); setSleep(today.sleep_hours === null ? "" : String(today.sleep_hours)); setPain(today.pain_reported); setNotes(today.notes ?? ""); } }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : t("recovery.loadError")); }); return () => { active = false; }; }, [t]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setSaved(false);
    try {
      const response = await fetch("/api/recovery", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ logged_on: localDateString(), fatigue: Number(fatigue), soreness: Number(soreness), sleep_hours: sleep ? Number(sleep) : null, pain_reported: pain, notes }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || t("recovery.saveError")); setEntry(data.entry); setSaved(true); window.dispatchEvent(new Event("formai:data-change"));
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("recovery.saveError")); }
    finally { setBusy(false); }
  }
  return <section className="recovery-card"><div className="recovery-heading"><span className="recovery-icon"><HeartPulse size={17}/></span><div><h3>{t("recovery.title")}</h3><p>{entry ? t("recovery.updated") : t("recovery.body")}</p></div>{saved && <span className="recovery-saved">{t("recovery.saved")}</span>}</div><form onSubmit={(event) => void save(event)} className="recovery-form"><label>{t("recovery.fatigue")} <b>{fatigue}/10</b><input type="range" min="1" max="10" value={fatigue} onChange={(event) => setFatigue(event.target.value)}/></label><label>{t("recovery.soreness")} <b>{soreness}/10</b><input type="range" min="1" max="10" value={soreness} onChange={(event) => setSoreness(event.target.value)}/></label><label className="sleep-field"><span><Moon size={13}/>{t("recovery.sleep")}</span><input type="number" min="0" max="24" step="0.5" value={sleep} onChange={(event) => setSleep(event.target.value)} placeholder="7.5"/></label><label className="pain-field"><input type="checkbox" checked={pain} onChange={(event) => setPain(event.target.checked)}/><span>{t("recovery.pain")}</span></label><button className="secondary-button" disabled={busy}>{busy ? <LoaderCircle className="spin" size={14}/> : t("recovery.save")}</button></form>{pain && <p className="recovery-safety">{t("recovery.painNote")}</p>}{error && <p className="form-error">{error}</p>}</section>;
}
