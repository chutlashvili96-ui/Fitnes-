import { planDay, type DayKey, type EngineProfile, type EngineSession } from "./coach-engine.ts";

export const programs = [
  { id: "strength", image: "/programs/strength.jpg", goal: "strength", location: null, days: ["push", "pull", "legs"] as DayKey[], offsets: [0, 2, 4] },
  { id: "muscle", image: "/exercises/dumbbell-bench-press/0.jpg", goal: "muscle_gain", location: null, days: ["push", "pull", "legs", "full"] as DayKey[], offsets: [0, 1, 3, 4] },
  { id: "fatloss", image: "/programs/cardio.jpg", goal: "fat_loss", location: null, days: ["full", "full", "full"] as DayKey[], offsets: [0, 2, 4] },
  { id: "home", image: "/exercises/push-up/0.jpg", goal: "general_fitness", location: "home", days: ["full", "full", "full"] as DayKey[], offsets: [0, 2, 4] },
] as const;
export type Program = (typeof programs)[number];

/** One week of workouts for the program, built from the athlete's own profile and history. */
export function programWeek(program: Program, sessions: EngineSession[], profile: EngineProfile, now = Date.now()) {
  const adjusted = { ...profile, goal: program.goal, training_location: program.location ?? profile.training_location };
  return program.days.map((day, index) => ({ day, offset: program.offsets[index]!, items: planDay(day, sessions, adjusted, { seed: index + 1, now: now + program.offsets[index]! * 86400000 }) })).filter((entry) => entry.items.length > 0);
}
