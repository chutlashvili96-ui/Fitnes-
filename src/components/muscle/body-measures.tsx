"use client";

/* eslint-disable @next/next/no-img-element -- local anatomy render */
type Key = "chest_cm" | "arms_cm" | "waist_cm" | "hips_cm" | "thighs_cm";
type Entry = Record<Key, number | null>;
// Marker positions in percent of public/anatomy/front.jpg.
const spots: [Key, number, number][] = [["chest_cm", 40, 22], ["arms_cm", 24, 31], ["waist_cm", 50, 47], ["hips_cm", 50, 58], ["thighs_cm", 36, 74]];

export function BodyMeasures({ entries, selected, onSelect, t }: { entries: Entry[]; selected: string; onSelect: (key: Key) => void; t: (key: string) => string }) {
  const rows = spots.map(([key, x, y]) => {
    const values = entries.map((entry) => entry[key]).filter((value): value is number => value !== null).map(Number);
    const latest = values.at(-1) ?? null;
    return { key, x, y, latest, delta: values.length > 1 ? Math.round((latest! - values[0]!) * 10) / 10 : null };
  });
  return <article className="progress-chart-card body-measures">
    <h3>{t("measure.title")}</h3><p>{t("measure.body")}</p>
    <div className="body-measures-grid">
      <div className="body-figure"><img src="/anatomy/front.jpg" alt=""/>{rows.map((row) => <button type="button" key={row.key} className={selected === row.key ? "on" : ""} style={{ left: `${row.x}%`, top: `${row.y}%` }} onClick={() => onSelect(row.key)} aria-label={t(`progress.short.${row.key}`)}/>)}</div>
      <ul>{rows.map((row) => <li key={row.key}><button type="button" className={selected === row.key ? "on" : ""} aria-pressed={selected === row.key} onClick={() => onSelect(row.key)}><span>{t(`progress.short.${row.key}`)}<small>{row.latest === null ? "—" : `${row.latest} cm`}</small></span><b>{row.delta === null ? "—" : `${row.delta > 0 ? "+" : ""}${row.delta} cm`}</b></button></li>)}</ul>
    </div>
  </article>;
}
