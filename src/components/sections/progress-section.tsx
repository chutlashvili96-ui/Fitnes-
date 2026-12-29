"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { BarChart3, ImagePlus, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { DeleteConfirmDialog } from "@/components/dashboard/delete-confirm-dialog";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { localDateString } from "@/lib/local-date";

type Entry = { id: string; measured_at: string; weight_kg: number | null; chest_cm: number | null; waist_cm: number | null; hips_cm: number | null; arms_cm: number | null; thighs_cm: number | null; notes: string | null };
type ProgressPhoto = { id: string; taken_at: string; label: string | null; signed_url: string | null };
const measures = ["weight_kg", "chest_cm", "waist_cm", "hips_cm", "arms_cm", "thighs_cm"] as const;
type Measure = typeof measures[number];

export function ProgressSection({ t }: { t: (key: string) => string }) {
  const [entries, setEntries] = useState<Entry[]>([]); const [photos, setPhotos] = useState<ProgressPhoto[]>([]); const [values, setValues] = useState<Record<Measure, string>>({ weight_kg: "", chest_cm: "", waist_cm: "", hips_cm: "", arms_cm: "", thighs_cm: "" });
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10)); const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [chartRange, setChartRange] = useState<"week" | "month" | "year" | "all">("year");
  const [pendingDelete, setPendingDelete] = useState<{ id: string; type: "entry" | "photo"; message: string } | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try { const response = await fetch("/api/progress"); const data = await response.json(); if (!response.ok) throw new Error(); setEntries(data.entries); setPhotos(data.photos ?? []); }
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
      setValues({ weight_kg: "", chest_cm: "", waist_cm: "", hips_cm: "", arms_cm: "", thighs_cm: "" }); setNotes(""); await load(); window.dispatchEvent(new Event("formai:data-change"));
    } catch { setError(t("progress.saveError")); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    try { const response = await fetch(`/api/progress?id=${encodeURIComponent(id)}`, { method: "DELETE" }); if (!response.ok) throw new Error(); await load(); window.dispatchEvent(new Event("formai:data-change")); }
    catch { setError(t("progress.deleteError")); }
  }
  const chart = entries.filter((entry) => entry.weight_kg !== null).map((entry) => ({ ...entry, dateLabel: new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(`${entry.measured_at}T12:00:00`)) }));
  const rangeDays = chartRange === "week" ? 7 : chartRange === "month" ? 30 : chartRange === "year" ? 365 : null;
  const rangeStart = rangeDays === null ? null : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - rangeDays + 1);
  const visibleChart = rangeStart ? chart.filter((entry) => entry.measured_at >= localDateString(rangeStart)) : chart;
  const latestInRange = (daysBack: number, daysForward: number) => {
    const today = new Date(); const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysBack).toISOString().slice(0, 10); const to = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysForward).toISOString().slice(0, 10);
    return [...entries].reverse().find((entry) => entry.weight_kg !== null && entry.measured_at >= from && entry.measured_at <= to)?.weight_kg ?? null;
  };
  const currentWeekWeight = latestInRange(7, 0); const priorWeekWeight = latestInRange(14, 7);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const monthEntries = chart.filter((entry) => entry.measured_at >= thirtyDaysAgo);
  const currentMonthStartWeight = monthEntries[0]?.weight_kg ?? null; const monthEndWeight = monthEntries.at(-1)?.weight_kg ?? null;
  const weeklyChange = currentWeekWeight !== null && priorWeekWeight !== null ? currentWeekWeight - priorWeekWeight : null;
  const monthlyChange = currentMonthStartWeight !== null && monthEndWeight !== null ? monthEndWeight - currentMonthStartWeight : null;
  async function uploadPhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); setBusy(true); setError("");
    try { const response = await fetch("/api/progress/photos", { method: "POST", body: data }); const result = await response.json(); if (!response.ok) throw new Error(result.error || t("progress.photoError")); form.reset(); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : t("progress.photoError")); }
    finally { setBusy(false); }
  }
  async function removePhoto(id: string) {
    try { const response = await fetch(`/api/progress/photos?id=${encodeURIComponent(id)}`, { method: "DELETE" }); if (!response.ok) throw new Error(); await load(); }
    catch { setError(t("progress.photoError")); }
  }

  return <><div className="records-layout"><section className="records-main"><div className="records-heading"><div><div className="feature-label"><BarChart3 size={15}/>{t("progress.label")}</div><h2>{t("progress.history")}</h2><p>{t("progress.historyBody")}</p></div></div>
    <div className="progress-summary-grid"><article><span>{t("progress.weeklySummary")}</span><strong>{weeklyChange === null ? "—" : `${weeklyChange > 0 ? "+" : ""}${weeklyChange.toFixed(1)} kg`}</strong><small>{weeklyChange === null ? t("progress.needMoreEntries") : t("progress.weeklyChange")}</small></article><article><span>{t("progress.monthlySummary")}</span><strong>{monthlyChange === null ? "—" : `${monthlyChange > 0 ? "+" : ""}${monthlyChange.toFixed(1)} kg`}</strong><small>{monthlyChange === null ? t("progress.needMoreEntries") : t("progress.monthlyChange")}</small></article></div>
    <article className="progress-chart-card"><header className="progress-chart-heading"><h3>{t("progress.weightTrend")}</h3><div className="progress-range" role="group" aria-label={t("progress.weightTrend")}>{([ ["week", "7D"], ["month", "30D"], ["year", "1Y"], ["all", "ALL"] ] as const).map(([range, label]) => <button type="button" key={range} aria-pressed={chartRange === range} className={chartRange === range ? "selected" : ""} onClick={() => setChartRange(range)}>{label}</button>)}</div></header>{visibleChart.length < 2 ? <div className="chart-message"><BarChart3 size={20}/><span>{visibleChart.length === 1 ? t("progress.onePoint") : t("progress.noWeights")}</span></div> : <div className="weight-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={visibleChart} margin={{ top: 10, right: 12, left: -22, bottom: 0 }}><CartesianGrid stroke="#edf0e9" vertical={false}/><XAxis dataKey="dateLabel" tick={{ fill: "#899286", fontSize: 10 }} axisLine={false} tickLine={false}/><YAxis domain={["dataMin - 2", "dataMax + 2"]} tick={{ fill: "#899286", fontSize: 10 }} axisLine={false} tickLine={false}/><Tooltip formatter={(value) => [`${value} kg`, t("progress.weight")]} contentStyle={{ border: "1px solid #e8ece4", borderRadius: 9, fontSize: 11 }}/><Line type="monotone" dataKey="weight_kg" stroke="#a9fb24" strokeWidth={2.5} dot={{ fill: "#a9fb24", stroke: "#161b1c", strokeWidth: 2, r: 4 }}/></LineChart></ResponsiveContainer></div>}</article>
    <article className="progress-chart-card photo-card"><div className="records-heading compact-heading"><div><h3>{t("progress.photos")}</h3><p>{t("progress.photoNote")}</p></div></div><form className="photo-upload" onSubmit={(event) => void uploadPhoto(event)}><label>{t("progress.photoLabel")}<input required name="photo" type="file" accept="image/jpeg,image/png,image/webp"/></label><label>{t("progress.photoCaption")}<input name="label" maxLength={80} placeholder={t("progress.photoCaptionHint")}/></label><button className="secondary-button" disabled={busy}><ImagePlus size={14}/>{t("progress.uploadPhoto")}</button></form>{photos.length > 0 && <><div className="photo-grid">{photos.map((photo) => <article className="photo-tile" key={photo.id}>{photo.signed_url && <Image src={photo.signed_url} alt={photo.label || t("progress.photos")} width={300} height={400} unoptimized loading="lazy"/>}<div><strong>{photo.label || new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(`${photo.taken_at}T12:00:00`))}</strong><button className="record-delete" onClick={() => setPendingDelete({ id: photo.id, type: "photo", message: t("progress.photoConfirmDelete") })} aria-label={t("common.delete")}><Trash2 size={14}/></button></div></article>)}</div>{photos.length > 1 && <div className="photo-compare"><h4>{t("progress.compare")}</h4><div>{[photos[0], photos[photos.length - 1]].map((photo, index) => <figure key={photo.id}><figcaption>{t(index === 0 ? "progress.before" : "progress.after")}</figcaption>{photo.signed_url && <Image src={photo.signed_url} alt={photo.label || t(index === 0 ? "progress.before" : "progress.after")} width={300} height={400} unoptimized loading="lazy"/>}<small>{photo.label || photo.taken_at}</small></figure>)}</div></div>}</>}</article>
    <div className="records-heading compact-heading"><div><h2>{t("progress.entries")}</h2></div></div>
    {loading ? <div className="record-empty"><LoaderCircle className="spin" size={19}/>{t("common.loading")}</div> : entries.length === 0 ? <div className="record-empty"><div className="empty-symbol"><BarChart3 size={19}/></div><strong>{t("progress.emptyTitle")}</strong><p>{t("progress.emptyBody")}</p></div> : <div className="record-list">{[...entries].reverse().map((entry) => <article className="record-card progress-record" key={entry.id}><div className="record-card-head"><div><span className="record-date">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(`${entry.measured_at}T12:00:00`))}</span><div className="measurement-values">{measures.filter((key) => entry[key] !== null).map((key) => <span key={key}><b>{entry[key]}</b> {t(`progress.${key}`)}</span>)}</div></div><button className="record-delete" onClick={() => setPendingDelete({ id: entry.id, type: "entry", message: t("progress.confirmDelete") })} aria-label={t("common.delete")}><Trash2 size={15}/></button></div>{entry.notes && <p className="record-notes">{entry.notes}</p>}</article>)}</div>}
  </section><section className="records-form-card"><div className="form-section-head"><span>+</span><div><h2>{t("progress.addEntry")}</h2><p>{t("progress.addEntryBody")}</p></div></div><form onSubmit={save} className="record-form"><label>{t("progress.date")}<input required type="date" value={date} onChange={(e) => setDate(e.target.value)}/></label><div className="form-grid">{measures.map((key) => <label key={key}>{t(`progress.${key}`)}<input type="number" min={key === "weight_kg" ? 25 : 10} max={key === "weight_kg" ? 400 : 250} step="0.1" value={values[key]} onChange={(e) => setValues((current) => ({ ...current, [key]: e.target.value }))}/></label>)}</div><label>{t("progress.notes")}<textarea rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)}/></label>{error && <p className="form-error">{error}</p>}<button className="auth-submit" disabled={busy || measures.every((key) => !values[key])}>{busy ? <LoaderCircle className="spin" size={16}/> : t("progress.saveEntry")}<Plus size={16}/></button></form></section></div><DeleteConfirmDialog open={pendingDelete !== null} message={pendingDelete?.message ?? ""} cancelLabel={t("common.cancel")} confirmLabel={t("common.delete")} onCancel={() => setPendingDelete(null)} onConfirm={() => { const pending = pendingDelete; setPendingDelete(null); if (pending?.type === "entry") void remove(pending.id); else if (pending) void removePhoto(pending.id); }}/></>;
}
