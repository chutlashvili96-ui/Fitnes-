"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { BarChart3, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Entry = { id: string; measured_at: string; weight_kg: number | null; chest_cm: number | null; waist_cm: number | null; hips_cm: number | null; arms_cm: number | null; thighs_cm: number | null; notes: string | null };
const measures = ["weight_kg", "chest_cm", "waist_cm", "hips_cm", "arms_cm", "thighs_cm"] as const;
type Measure = typeof measures[number];

export function ProgressSection({ t }: { t: (key: string) => string }) {
  const [entries, setEntries] = useState<Entry[]>([]); const [values, setValues] = useState<Record<Measure, string>>({ weight_kg: "", chest_cm: "", waist_cm: "", hips_cm: "", arms_cm: "", thighs_cm: "" });
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10)); const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    try { const response = await fetch("/api/progress"); const data = await response.json(); if (!response.ok) throw new Error(); setEntries(data.entries); }
    catch { setError(t("progress.loadError")); }
    finally { setLoading(false); }
  }, [t]);
  useEffect(() => { void load(); }, [load]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const body = Object.fromEntries(measures.map((key) => [key, values[key] ? Number(values[key]) : null]));
      const response = await fetch("/api/progress", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, measured_at: date, notes }) });
      if (!response.ok) throw new Error();
      setValues({ weight_kg: "", chest_cm: "", waist_cm: "", hips_cm: "", arms_cm: "", thighs_cm: "" }); setNotes(""); await load();
    } catch { setError(t("progress.saveError")); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!window.confirm(t("progress.confirmDelete"))) return;
    try { const response = await fetch(`/api/progress?id=${encodeURIComponent(id)}`, { method: "DELETE" }); if (!response.ok) throw new Error(); await load(); }
    catch { setError(t("progress.deleteError")); }
  }
  const chart = entries.filter((entry) => entry.weight_kg !== null).map((entry) => ({ ...entry, dateLabel: new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(`${entry.measured_at}T12:00:00`)) }));

  return <div className="records-layout"><section className="records-main"><div className="records-heading"><div><div className="feature-label"><BarChart3 size={15}/>{t("progress.label")}</div><h2>{t("progress.history")}</h2><p>{t("progress.historyBody")}</p></div></div>
    <article className="progress-chart-card"><h3>{t("progress.weightTrend")}</h3>{chart.length < 2 ? <div className="chart-message"><BarChart3 size={20}/><span>{chart.length === 1 ? t("progress.onePoint") : t("progress.noWeights")}</span></div> : <div className="weight-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={chart} margin={{ top: 10, right: 12, left: -22, bottom: 0 }}><CartesianGrid stroke="#edf0e9" vertical={false}/><XAxis dataKey="dateLabel" tick={{ fill: "#899286", fontSize: 10 }} axisLine={false} tickLine={false}/><YAxis domain={["dataMin - 2", "dataMax + 2"]} tick={{ fill: "#899286", fontSize: 10 }} axisLine={false} tickLine={false}/><Tooltip formatter={(value) => [`${value} kg`, t("progress.weight")]} contentStyle={{ border: "1px solid #e8ece4", borderRadius: 9, fontSize: 11 }}/><Line type="monotone" dataKey="weight_kg" stroke="#8eaf57" strokeWidth={2.5} dot={{ fill: "#8eaf57", strokeWidth: 2, r: 4 }}/></LineChart></ResponsiveContainer></div>}</article>
    <div className="records-heading compact-heading"><div><h2>{t("progress.entries")}</h2></div></div>
    {loading ? <div className="record-empty"><LoaderCircle className="spin" size={19}/>{t("common.loading")}</div> : entries.length === 0 ? <div className="record-empty"><div className="empty-symbol"><BarChart3 size={19}/></div><strong>{t("progress.emptyTitle")}</strong><p>{t("progress.emptyBody")}</p></div> : <div className="record-list">{[...entries].reverse().map((entry) => <article className="record-card progress-record" key={entry.id}><div className="record-card-head"><div><span className="record-date">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(`${entry.measured_at}T12:00:00`))}</span><div className="measurement-values">{measures.filter((key) => entry[key] !== null).map((key) => <span key={key}><b>{entry[key]}</b> {t(`progress.${key}`)}</span>)}</div></div><button className="record-delete" onClick={() => void remove(entry.id)} aria-label={t("common.delete")}><Trash2 size={15}/></button></div>{entry.notes && <p className="record-notes">{entry.notes}</p>}</article>)}</div>}
  </section><section className="records-form-card"><div className="form-section-head"><span>+</span><div><h2>{t("progress.addEntry")}</h2><p>{t("progress.addEntryBody")}</p></div></div><form onSubmit={save} className="record-form"><label>{t("progress.date")}<input required type="date" value={date} onChange={(e) => setDate(e.target.value)}/></label><div className="form-grid">{measures.map((key) => <label key={key}>{t(`progress.${key}`)}<input type="number" min={key === "weight_kg" ? 25 : 10} max={key === "weight_kg" ? 400 : 250} step="0.1" value={values[key]} onChange={(e) => setValues((current) => ({ ...current, [key]: e.target.value }))}/></label>)}</div><label>{t("progress.notes")}<textarea rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)}/></label>{error && <p className="form-error">{error}</p>}<button className="auth-submit" disabled={busy || measures.every((key) => !values[key])}>{busy ? <LoaderCircle className="spin" size={16}/> : t("progress.saveEntry")}<Plus size={16}/></button></form></section></div>;
}
