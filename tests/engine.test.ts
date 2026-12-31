import test from "node:test";
import assert from "node:assert/strict";
import { generateWorkout, muscleStats, recommendToday, suggestWeight, suitable, weekStreak, type EngineSession } from "../src/lib/coach-engine.ts";

const now = Date.parse("2026-12-31T12:00:00Z");
const session = (hoursAgo: number, name: string, count: number, reps: number, weight: number, effort = 8): EngineSession => {
  const at = new Date(now - hoursAgo * 3600_000).toISOString();
  return { started_at: at, completed_at: at, workout_sets: Array.from({ length: count }, () => ({ reps, weight_kg: weight, effort_rating: effort, completed_at: at, exercise_name: name })) };
};
const profile = { goal: "muscle_gain", experience: "intermediate", training_days: 4, training_location: "gym" };

test("recovery status follows logged sets and time", () => {
  assert.equal(muscleStats([], now).mid_chest.status, "none");
  assert.equal(muscleStats([session(1, "Barbell bench press", 10, 8, 80)], now).mid_chest.status, "fatigued");
  assert.equal(muscleStats([session(48, "Barbell bench press", 10, 8, 80)], now).mid_chest.status, "partial");
  assert.equal(muscleStats([session(120, "Barbell bench press", 10, 8, 80)], now).mid_chest.status, "ready");
  assert.equal(muscleStats([session(1, "Barbell bench press", 10, 8, 80)], now).quads.status, "none");
});

test("a fatigued muscle gets a light session", () => {
  const plan = generateWorkout("chest", [session(1, "Barbell bench press", 12, 8, 80)], profile, { now });
  assert.equal(plan.light, true);
  assert.ok(plan.items.length <= 2 && plan.items.every((item) => item.sets === 2));
});

test("workouts change after the previous one", () => {
  const first = generateWorkout("chest", [], profile, { now });
  assert.equal(first.items.length, 4);
  const done = first.items.map((item) => session(96, item.name, 3, 10, 40).workout_sets).flat();
  const second = generateWorkout("chest", [{ started_at: done[0]!.completed_at!, workout_sets: done }], profile, { now });
  assert.ok(second.items.filter((item) => first.items.some((other) => other.slug === item.slug)).length <= 2);
});

test("weight advice only comes from history", () => {
  assert.equal(suggestWeight("Barbell bench press", "8–10", [], { now }), null);
  assert.equal(suggestWeight("Barbell bench press", "8–10", [session(72, "Barbell bench press", 3, 10, 80)], { now })?.weight, 82.5);
  assert.equal(suggestWeight("Barbell bench press", "8–10", [session(72, "Barbell bench press", 3, 6, 80)], { now })?.reason, "reduce");
  assert.equal(suggestWeight("Barbell bench press", "8–10", [session(72, "Barbell bench press", 3, 10, 80, 10)], { now })?.weight, 80);
});

test("equipment and injuries limit the choice", () => {
  assert.ok(suitable({ training_location: "home" }).every((item) => item.equipment === "bodyweight"));
  assert.ok(!suitable({ injuries: ["მუხლი"] }).some((item) => item.pattern === "squat"));
});

test("today avoids what was just trained; streak counts weeks", () => {
  const push = [session(2, "Barbell bench press", 8, 8, 80), session(2, "Dumbbell shoulder press", 6, 8, 20), session(2, "Cable triceps pushdown", 8, 10, 20)];
  const today = recommendToday(push, profile, { now });
  assert.notEqual(today.day, "push");
  assert.equal(today.trainedToday, true);
  assert.equal(recommendToday(push, profile, { now, checkIn: { logged_on: "2026-12-31", fatigue: 3, soreness: 3, sleep_hours: 8, pain_reported: true } }).rest, true);
  assert.equal(weekStreak([session(2, "Plank", 1, 30, 0), session(24 * 7, "Plank", 1, 30, 0)], now), 2);
});
