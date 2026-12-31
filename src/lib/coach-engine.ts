// Deterministic training engine: every number here comes from logged sets and the saved profile.
import { catalog, type CatalogExercise } from "./exercise-catalog.ts";
import { groupOf, regions, regionsOf, type MuscleGroup, type Region } from "./muscles.ts";
import { estimateOneRepMax, setExerciseName, type LoggedSet } from "./training.ts";

export type EngineSet = LoggedSet & { effort_rating?: number | null };
export type EngineSession = { started_at: string; completed_at?: string | null; workout_sets: EngineSet[] };
export type EngineProfile = { goal?: string | null; experience?: string | null; training_days?: number | null; training_location?: string | null; equipment?: string[] | null; injuries?: string[] | null; limitations?: string[] | null; preferred_exercises?: string[] | null; disliked_exercises?: string[] | null };
export type CheckIn = { logged_on: string; fatigue: number; soreness: number; sleep_hours: number | null; pain_reported: boolean } | null | undefined;
export type Status = "none" | "ready" | "partial" | "fatigued";
export type MuscleStat = { region: Region; status: Status; fatigue: number; readyInHours: number; lastTrained: string | null; sets7d: number; reps7d: number; volume7d: number; sessions28d: number; effort7d: number | null; progression: number | null };
export type WeightAdvice = { weight: number; reason: "increase" | "keep" | "reduce" | "return" | "light" | "converted"; last: string };
export type PlanItem = { slug: string; name: string; region: Region; sets: number; reps: string; rest: number; advice: WeightAdvice | null };
export type Plan = { group: MuscleGroup | null; items: PlanItem[]; light: boolean; notes: string[] };

const hour = 3600_000, day = 24 * hour;
const bigRegions = new Set<Region>(["upper_chest", "mid_chest", "lower_chest", "quads", "hamstrings", "glutes", "lats", "lower_back"]);
export const PARTIAL_AT = 2.5, FATIGUED_AT = 6;

const fallbackRules: [RegExp, Region[], Region[]][] = [
  [/incline.*(press|bench)/, ["upper_chest"], ["front_delts", "triceps"]],
  [/(bench|chest).*press|push[- ]?up/, ["mid_chest"], ["triceps", "front_delts"]],
  [/fly|pec/, ["mid_chest"], ["front_delts"]],
  [/(shoulder|overhead|military).*press/, ["front_delts"], ["side_delts", "triceps"]],
  [/lateral raise/, ["side_delts"], []],
  [/romanian|leg curl/, ["hamstrings"], ["glutes"]],
  [/deadlift/, ["lower_back", "glutes", "hamstrings"], []],
  [/squat|leg press|lunge/, ["quads", "glutes"], ["hamstrings"]],
  [/pull[- ]?up|pulldown|chin/, ["lats"], ["biceps"]],
  [/row/, ["rhomboids", "lats"], ["biceps"]],
  [/tricep|pushdown|skull/, ["triceps"], []],
  [/curl/, ["biceps"], ["forearms"]],
  [/calf/, ["calves"], []],
  [/hip thrust|bridge/, ["glutes"], ["hamstrings"]],
  [/crunch|plank|sit[- ]?up|leg raise/, ["abs"], []],
];

export const findExercise = (name: string) => catalog.find((item) => item.name.toLowerCase() === name.trim().toLowerCase() || item.slug === name);

export function musclesOf(name: string): { primary: Region[]; secondary: Region[] } {
  const exact = findExercise(name);
  if (exact) return exact;
  const rule = fallbackRules.find(([pattern]) => pattern.test(name.toLowerCase()));
  return rule ? { primary: rule[1], secondary: rule[2] } : { primary: [], secondary: [] };
}

function flatten(sessions: EngineSession[]) {
  return sessions.flatMap((session, index) => session.workout_sets.flatMap((set) => {
    const name = setExerciseName(set);
    return name && (set.reps ?? 0) > 0 ? [{ name, session: index, time: Date.parse(set.completed_at ?? session.started_at), reps: set.reps ?? 0, weight: Number(set.weight_kg ?? 0), effort: set.effort_rating ?? null }] : [];
  }));
}

export function muscleStats(sessions: EngineSession[], now = Date.now()): Record<Region, MuscleStat> {
  const sets = flatten(sessions).map((set) => ({ ...set, muscles: musclesOf(set.name) }));
  return Object.fromEntries(regions.map((region) => {
    const halfLife = (bigRegions.has(region) ? 36 : 24) * hour;
    let fatigue = 0, sets7d = 0, reps7d = 0, volume7d = 0, last = 0;
    const efforts: number[] = []; const trained = new Set<number>(); const recent: number[] = [], older: number[] = [];
    for (const set of sets) {
      const share = set.muscles.primary.includes(region) ? 1 : set.muscles.secondary.includes(region) ? 0.5 : 0;
      const age = now - set.time;
      if (!share || age < 0) continue;
      last = Math.max(last, set.time);
      const effort = set.effort ? Math.min(1.4, Math.max(0.6, set.effort / 7)) : 1;
      fatigue += share * effort * 0.5 ** (age / halfLife);
      if (age <= 7 * day) { sets7d += share; if (share === 1) { reps7d += set.reps; volume7d += set.weight * set.reps; if (set.effort) efforts.push(set.effort); } }
      if (age <= 28 * day) trained.add(set.session);
      const e1rm = share === 1 ? estimateOneRepMax(set.weight, set.reps) : null;
      if (e1rm && age <= 28 * day) recent.push(e1rm); else if (e1rm && age <= 56 * day) older.push(e1rm);
    }
    const status: Status = !last ? "none" : fatigue >= FATIGUED_AT ? "fatigued" : fatigue >= PARTIAL_AT ? "partial" : "ready";
    return [region, {
      region, status, fatigue: Math.round(fatigue * 10) / 10,
      readyInHours: fatigue > PARTIAL_AT ? Math.ceil(Math.log2(fatigue / PARTIAL_AT) * halfLife / hour) : 0,
      lastTrained: last ? new Date(last).toISOString() : null, sets7d, reps7d, volume7d: Math.round(volume7d), sessions28d: trained.size,
      effort7d: efforts.length ? Math.round(efforts.reduce((a, b) => a + b, 0) / efforts.length * 10) / 10 : null,
      progression: recent.length && older.length ? Math.round((Math.max(...recent) / Math.max(...older) - 1) * 1000) / 10 : null,
    }];
  })) as Record<Region, MuscleStat>;
}

export function groupStat(stats: Record<Region, MuscleStat>, group: MuscleGroup): MuscleStat {
  const parts = regionsOf(group).map((region) => stats[region]);
  const worst = parts.reduce((a, b) => b.fatigue > a.fatigue || (b.status !== "none" && a.status === "none") ? b : a);
  return { ...worst, sets7d: Math.max(...parts.map((p) => p.sets7d)), volume7d: parts.reduce((sum, p) => sum + p.volume7d, 0), reps7d: parts.reduce((sum, p) => sum + p.reps7d, 0) };
}

function allowedEquipment(profile: EngineProfile) {
  if (profile.training_location !== "home") return null;
  const owned = (profile.equipment ?? []).join(" ").toLowerCase();
  const allowed = new Set<CatalogExercise["equipment"]>(["bodyweight"]);
  if (/dumbbell|hantel|kurzhantel|ჰანტელ/.test(owned)) allowed.add("dumbbell");
  if (/barbell|langhantel|შტანგ/.test(owned)) allowed.add("barbell");
  if (/cable|kabel|კაბელ|ბლოკ/.test(owned)) allowed.add("cable");
  if (/machine|maschine|ტრენაჟ/.test(owned)) allowed.add("machine");
  return allowed;
}

const restrictions: [RegExp, (exercise: CatalogExercise) => boolean][] = [
  [/knee|knie|მუხლ/, (e) => e.pattern === "squat" || e.pattern === "lunge" || e.slug === "leg-extension"],
  [/shoulder|schulter|მხარ|მხრ/, (e) => e.pattern === "overhead" || e.pattern === "dip" || e.slug === "upright-row" || e.slug === "incline-barbell-press"],
  [/back|rücken|წელ|ზურგ/, (e) => ["deadlift", "romanian-deadlift", "barbell-row", "barbell-squat", "russian-twist"].includes(e.slug)],
  [/wrist|handgelenk|მაჯ/, (e) => e.slug.includes("wrist") || e.slug === "push-up" || e.slug === "barbell-curl"],
  [/elbow|ellbogen|იდაყვ/, (e) => e.pattern === "dip" || e.primary.includes("triceps") && e.pattern === "extension"],
];

export function suitable(profile: EngineProfile): CatalogExercise[] {
  const equipment = allowedEquipment(profile);
  const complaints = [...(profile.injuries ?? []), ...(profile.limitations ?? [])].join(" ").toLowerCase();
  const disliked = (profile.disliked_exercises ?? []).map((name) => name.toLowerCase());
  return catalog.filter((exercise) => (!equipment || equipment.has(exercise.equipment))
    && !(profile.experience === "beginner" && exercise.level === 3)
    && !disliked.includes(exercise.name.toLowerCase())
    && !restrictions.some(([pattern, blocks]) => pattern.test(complaints) && blocks(exercise)));
}

export function checkInState(checkIn: CheckIn, now = Date.now()) {
  const fresh = checkIn && now - Date.parse(`${checkIn.logged_on}T00:00:00`) < 2 * day ? checkIn : null;
  return { pain: Boolean(fresh?.pain_reported), tired: Boolean(fresh && (fresh.fatigue >= 7 || fresh.soreness >= 7 || (fresh.sleep_hours !== null && Number(fresh.sleep_hours) < 6))) };
}

export function prescription(exercise: CatalogExercise, profile: EngineProfile) {
  const experience = profile.experience ?? "beginner";
  if (exercise.pattern === "hold") return { sets: 3, reps: "30–45", rest: 45 };
  if (exercise.pattern === "core" || exercise.pattern === "calf") return { sets: 3, reps: "12–15", rest: 45 };
  if (profile.goal === "strength") return exercise.compound ? { sets: experience === "beginner" ? 3 : 4, reps: "4–6", rest: 150 } : { sets: 3, reps: "8–10", rest: 90 };
  if (profile.goal === "fat_loss") return { sets: 3, reps: "10–15", rest: exercise.compound ? 75 : 45 };
  return exercise.compound ? { sets: experience === "advanced" ? 4 : 3, reps: "8–10", rest: 90 } : { sets: 3, reps: "10–15", rest: 60 };
}

const repRange = (reps: string) => { const found = (reps.match(/\d+/g) ?? ["8"]).map(Number); return { low: found[0]!, high: found.at(-1)! }; };

/** Suggests a load only when this exact exercise has been logged before. */
export function suggestWeight(name: string, reps: string, sessions: EngineSession[], options: { light?: boolean; tired?: boolean; now?: number } = {}): WeightAdvice | null {
  const exercise = findExercise(name);
  if (exercise?.equipment === "bodyweight") return null;
  const logged = flatten(sessions).filter((set) => set.name.toLowerCase() === name.toLowerCase() && set.weight > 0);
  if (!logged.length) return null;
  const latest = logged.reduce((a, b) => b.time > a.time ? b : a);
  const previous = logged.filter((set) => set.session === latest.session);
  const top = Math.max(...previous.map((set) => set.weight));
  const working = previous.filter((set) => set.weight === top);
  const { low, high } = repRange(reps);
  const step = exercise?.equipment === "dumbbell" ? 1 : 2.5;
  const big = exercise?.primary.some((region) => region === "quads" || region === "hamstrings" || region === "glutes" || region === "lower_back");
  const round = (value: number) => Math.max(step, Math.round(value / step) * step);
  const last = previous.map((set) => `${set.reps}×${set.weight}`).join(", ");
  const advice = (weight: number, reason: WeightAdvice["reason"]) => ({ weight: round(weight), reason, last });
  if ((options.now ?? Date.now()) - latest.time > 21 * day) return advice(top * 0.9, "return");
  if (options.light) return advice(top * 0.85, "light");
  // A very different rep range: convert through the estimated one-rep max.
  if (Math.max(...working.map((set) => set.reps)) < low - 2) {
    const e1rm = estimateOneRepMax(top, Math.max(...working.map((set) => set.reps)));
    if (e1rm) return advice(e1rm / (1 + (low + high) / 2 / 30), "converted");
  }
  if (!options.tired && working.every((set) => set.reps >= high && (set.effort === null || set.effort <= 8))) return advice(top + (exercise?.equipment === "dumbbell" ? 2 : big ? 5 : 2.5), "increase");
  if (working.some((set) => set.reps < low)) return advice(top * 0.95, "reduce");
  return advice(top, "keep");
}

function hash(text: string) { let value = 2166136261; for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619); return (value >>> 0) / 4294967295; }

/** Candidates for a muscle, best first. Recently used exercises sink so workouts rotate. */
export function candidates(group: MuscleGroup, sessions: EngineSession[], profile: EngineProfile, options: { seed?: number; focus?: Region; avoid?: string[] } = {}): CatalogExercise[] {
  const wanted = regionsOf(group);
  const sets = flatten(sessions);
  const usedIn = [...new Set([...sets].sort((a, b) => b.time - a.time).filter((set) => musclesOf(set.name).primary.some((r) => wanted.includes(r))).map((set) => set.session))].slice(0, 2);
  const namesIn = (index: number | undefined) => new Set(sets.filter((set) => set.session === index).map((set) => set.name.toLowerCase()));
  const lastNames = namesIn(usedIn[0]), earlierNames = namesIn(usedIn[1]);
  const preferred = (profile.preferred_exercises ?? []).map((name) => name.toLowerCase());
  const score = (exercise: CatalogExercise) => {
    const name = exercise.name.toLowerCase();
    return (options.focus && exercise.primary.includes(options.focus) ? 3 : 0) + (exercise.compound ? 1.5 : 0)
      + (preferred.includes(name) ? 2 : 0) - (lastNames.has(name) ? 2.5 : 0) - (earlierNames.has(name) ? 1 : 0)
      - (options.avoid?.includes(exercise.slug) ? 3 : 0) - (exercise.level === 3 ? 1 : 0)
      + hash(`${exercise.slug}:${options.seed ?? 0}:${usedIn.length}`) * (options.seed ? 3 : 1);
  };
  return suitable(profile).filter((exercise) => exercise.primary.some((region) => wanted.includes(region))).map((exercise) => ({ exercise, value: score(exercise) })).sort((a, b) => b.value - a.value).map((item) => item.exercise);
}

export function planItem(exercise: CatalogExercise, group: MuscleGroup, sessions: EngineSession[], profile: EngineProfile, state: { light: boolean; tired: boolean; fewerSets?: boolean; now?: number }): PlanItem {
  const base = prescription(exercise, profile);
  const sets = state.light ? 2 : Math.max(2, base.sets - (state.tired || state.fewerSets ? 1 : 0));
  const region = exercise.primary.find((item) => regionsOf(group).includes(item)) ?? exercise.primary[0]!;
  return { slug: exercise.slug, name: exercise.name, region, sets, reps: base.reps, rest: base.rest, advice: suggestWeight(exercise.name, base.reps, sessions, state) };
}

export function generateWorkout(group: MuscleGroup, sessions: EngineSession[], profile: EngineProfile, options: { seed?: number; focus?: Region; avoid?: string[]; checkIn?: CheckIn; now?: number } = {}): Plan {
  const now = options.now ?? Date.now();
  const stat = groupStat(muscleStats(sessions, now), group);
  const { pain, tired } = checkInState(options.checkIn, now);
  const light = stat.status === "fatigued" || pain;
  const fewerSets = stat.status === "partial" || stat.sets7d >= 20;
  const pool = candidates(group, sessions, profile, options);
  const small = !["chest", "lats", "quads"].includes(group);
  const count = light ? 2 : small || profile.experience === "beginner" || tired ? 3 : 4;
  const chosen: CatalogExercise[] = [];
  // At fatigue, prefer isolation work; otherwise open with one compound lift and vary the movement.
  const ordered = light ? [...pool].sort((a, b) => Number(a.compound) - Number(b.compound)) : pool;
  const compound = light ? undefined : ordered.find((item) => item.compound);
  if (compound) chosen.push(compound);
  for (const exercise of ordered) if (chosen.length < count && !chosen.includes(exercise) && !chosen.some((item) => item.pattern === exercise.pattern && item.equipment === exercise.equipment)) chosen.push(exercise);
  for (const exercise of ordered) if (chosen.length < count && !chosen.includes(exercise)) chosen.push(exercise);
  const notes = [stat.status === "fatigued" ? "fatigued" : null, pain ? "pain" : null, tired ? "tired" : null, stat.status === "partial" ? "partial" : null, stat.sets7d >= 20 ? "volume" : null, (profile.injuries?.length || profile.limitations?.length) ? "injury" : null, sessions.some((s) => s.workout_sets.length) ? null : "nohistory"].filter((note): note is string => Boolean(note));
  return { group, light, notes, items: chosen.map((exercise) => planItem(exercise, group, sessions, profile, { light, tired, fewerSets, now })) };
}

export type DayKey = "push" | "pull" | "legs" | "full";
const templates: Record<DayKey, MuscleGroup[]> = {
  push: ["chest", "front_delts", "side_delts", "triceps"],
  pull: ["lats", "rhomboids", "rear_delts", "biceps"],
  legs: ["quads", "hamstrings", "glutes", "calves", "abs"],
  full: ["quads", "chest", "lats", "hamstrings", "side_delts", "abs"],
};

const rotation = (profile: EngineProfile): DayKey[] => (profile.training_days ?? 3) <= 2 || (profile.experience === "beginner" && (profile.training_days ?? 3) <= 3) ? ["full"] : ["push", "pull", "legs"];

export function recommendToday(sessions: EngineSession[], profile: EngineProfile, options: { checkIn?: CheckIn; seed?: number; now?: number } = {}) {
  const now = options.now ?? Date.now();
  const stats = muscleStats(sessions, now);
  const { pain, tired } = checkInState(options.checkIn, now);
  const scored = rotation(profile).map((key, order) => {
    const parts = templates[key].map((group) => groupStat(stats, group));
    const value = parts.reduce((sum, stat) => sum + (stat.status === "fatigued" ? -12 : stat.status === "partial" ? -4 : 0) + (stat.lastTrained ? Math.min(10, (now - Date.parse(stat.lastTrained)) / day) : 10), 0) / parts.length;
    return { key, order, value, blocked: parts.filter((stat) => stat.status === "fatigued").length >= parts.length / 2 };
  }).sort((a, b) => Number(a.blocked) - Number(b.blocked) || b.value - a.value || a.order - b.order);
  const best = scored[0]!;
  const trainedToday = sessions.some((session) => session.workout_sets.length > 0 && new Date(session.started_at).toDateString() === new Date(now).toDateString());
  const rest = pain || best.blocked;
  const items = rest ? [] : planDay(best.key, sessions, profile, options);
  return { day: best.key, groups: templates[best.key], items, rest, pain, tired, trainedToday };
}

/** One exercise per muscle of the day, skipping muscles that are still fatigued. */
export function planDay(key: DayKey, sessions: EngineSession[], profile: EngineProfile, options: { checkIn?: CheckIn; seed?: number; now?: number } = {}): PlanItem[] {
  const now = options.now ?? Date.now();
  const stats = muscleStats(sessions, now);
  const { tired } = checkInState(options.checkIn, now);
  const items: PlanItem[] = [];
  for (const group of templates[key]) {
    const stat = groupStat(stats, group);
    if (stat.status === "fatigued" || items.length >= (profile.experience === "beginner" || tired ? 4 : 5)) continue;
    const exercise = candidates(group, sessions, profile, { seed: options.seed }).find((item) => !items.some((other) => other.slug === item.slug));
    if (exercise) items.push(planItem(exercise, group, sessions, profile, { light: false, tired, fewerSets: stat.status === "partial", now }));
  }
  return items;
}

/** Seven days from today with the training days spread evenly. */
export function weekPlan(first: DayKey, profile: EngineProfile, trainedToday: boolean) {
  const keys = rotation(profile);
  const count = Math.min(7, Math.max(1, profile.training_days ?? 3));
  const slots = new Set(Array.from({ length: count }, (_, i) => Math.floor(i * 7 / count) + (trainedToday ? 1 : 0)));
  let next = keys.indexOf(first);
  return Array.from({ length: 7 }, (_, offset) => ({ offset, day: slots.has(offset) ? keys[next++ % keys.length]! : null }));
}

export function weekStreak(sessions: EngineSession[], now = Date.now()) {
  const monday = (time: number) => { const date = new Date(time); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() - (date.getDay() + 6) % 7); return date.getTime(); };
  const weeks = new Set(sessions.filter((s) => s.workout_sets.length).map((s) => monday(Date.parse(s.started_at))));
  let cursor = monday(now), streak = 0;
  if (!weeks.has(cursor)) cursor = monday(cursor - day);
  while (weeks.has(cursor)) { streak += 1; cursor = monday(cursor - day); }
  return streak;
}

export function neglected(stats: Record<Region, MuscleStat>, now = Date.now()): MuscleGroup[] {
  if (!Object.values(stats).some((stat) => stat.lastTrained)) return [];
  const major: MuscleGroup[] = ["chest", "lats", "quads", "hamstrings", "glutes", "side_delts", "rear_delts", "biceps", "triceps", "abs", "calves"];
  return major.filter((group) => { const last = groupStat(stats, group).lastTrained; return !last || now - Date.parse(last) > 10 * day; });
}

export const excessive = (stats: Record<Region, MuscleStat>) => [...new Set(regions.filter((region) => stats[region].sets7d >= 20).map(groupOf))];
