// Multi-day planning on top of the training engine: a split per number of days, then exercises per muscle.
import { candidates, planItem, type EngineProfile, type EngineSession, type PlanItem } from "./coach-engine.ts";
import { type MuscleGroup, type Region } from "./muscles.ts";

export type SessionKind = "push" | "pull" | "legs" | "full" | "upper" | "lower" | "core";
export type ScheduledSession = { date: string; kind: SessionKind; items: PlanItem[] };

// `isolation` slots take a single-joint movement when there is one (lateral raise rather than upright row).
type Slot = [MuscleGroup, Region?, "isolation"?];
// Ordered: large muscles first, so the heavy lifts open the session.
const slots: Record<SessionKind, Slot[]> = {
  push: [["chest", "mid_chest"], ["front_delts"], ["chest", "upper_chest"], ["side_delts", undefined, "isolation"], ["triceps"], ["triceps", undefined, "isolation"]],
  pull: [["lats"], ["rhomboids"], ["lats"], ["rear_delts", undefined, "isolation"], ["biceps"], ["biceps", undefined, "isolation"]],
  legs: [["quads"], ["hamstrings"], ["glutes"], ["quads"], ["calves"], ["abs"]],
  full: [["quads"], ["chest"], ["lats"], ["hamstrings"], ["side_delts", undefined, "isolation"], ["abs"]],
  upper: [["chest"], ["lats"], ["front_delts"], ["rhomboids"], ["biceps"], ["triceps"]],
  lower: [["quads"], ["hamstrings"], ["glutes"], ["adductors"], ["calves"], ["abs"]],
  core: [["abs"], ["obliques"], ["lower_back"], ["calves"], ["forearms"]],
};

export function splitFor(days: number, profile: EngineProfile): SessionKind[] {
  const count = Math.min(7, Math.max(1, Math.round(days)));
  if (count <= 3 && (profile.experience ?? "beginner") === "beginner") return Array<SessionKind>(count).fill("full");
  const splits: SessionKind[][] = [
    ["full"],
    ["upper", "lower"],
    ["push", "pull", "legs"],
    ["upper", "lower", "upper", "lower"],
    ["push", "pull", "legs", "upper", "lower"],
    ["push", "pull", "legs", "push", "pull", "legs"],
    // Seven days: the last one stays light so the week still has recovery in it.
    ["push", "pull", "legs", "push", "pull", "legs", "core"],
  ];
  return splits[count - 1]!;
}

/** Weekdays are 0 = Monday … 6 = Sunday. Spreads `count` training days evenly, starting at `first`. */
export function spreadWeekdays(count: number, first: number): number[] {
  const days = Math.min(7, Math.max(1, Math.round(count)));
  return Array.from({ length: days }, (_, index) => (first + Math.floor(index * 7 / days)) % 7).sort((a, b) => a - b);
}
export const weekdayOf = (date: Date) => (date.getDay() + 6) % 7;

export function planSession(kind: SessionKind, sessions: EngineSession[], profile: EngineProfile, options: { used?: string[]; seed?: number; now?: number } = {}): PlanItem[] {
  const limit = kind === "core" ? 4 : (profile.experience ?? "beginner") === "beginner" ? 5 : 6;
  const items: PlanItem[] = [];
  for (const [group, focus, style] of slots[kind]) {
    if (items.length >= limit) break;
    const pool = candidates(group, sessions, profile, { seed: options.seed, focus, avoid: options.used }).filter((item) => !items.some((other) => other.slug === item.slug));
    // In a gym, chest and triceps work starts from weights that can be loaded step by step, not from dips.
    const loaded = profile.training_location !== "home" && (group === "chest" || group === "triceps") ? pool.filter((item) => item.equipment !== "bodyweight") : [];
    const ranked = loaded.length ? loaded : pool;
    const exercise = (style === "isolation" ? ranked.find((item) => !item.compound) : undefined) ?? ranked[0];
    if (exercise) items.push(planItem(exercise, group, sessions, profile, { light: kind === "core", tired: false, now: options.now }));
  }
  return items;
}

const pad = (value: number) => String(value).padStart(2, "0");
const localDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Dated sessions for the chosen weekdays over the next `weeks` weeks. Each week starts the split again. */
export function planSchedule(input: { weekdays: number[]; weeks: number; start: Date; sessions: EngineSession[]; profile: EngineProfile; seed?: number }): ScheduledSession[] {
  const weekdays = new Set(input.weekdays.filter((day) => day >= 0 && day <= 6));
  if (!weekdays.size) return [];
  const split = splitFor(weekdays.size, input.profile);
  const weeks = Math.min(4, Math.max(1, Math.round(input.weeks)));
  const result: ScheduledSession[] = [];
  for (let week = 0; week < weeks; week += 1) {
    const used: string[] = [];
    let index = 0;
    for (let offset = week * 7; offset < week * 7 + 7; offset += 1) {
      const date = new Date(input.start.getFullYear(), input.start.getMonth(), input.start.getDate() + offset, 12);
      if (!weekdays.has(weekdayOf(date))) continue;
      const kind = split[index % split.length]!;
      // The same seed in every week keeps the exercises stable, so loads can progress.
      const items = planSession(kind, input.sessions, input.profile, { used, seed: input.seed, now: date.getTime() });
      used.push(...items.map((item) => item.slug));
      index += 1;
      if (items.length) result.push({ date: localDate(date), kind, items });
    }
  }
  return result;
}
