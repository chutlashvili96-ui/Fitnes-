import { test } from "node:test";
import assert from "node:assert/strict";
import { alternatives, estimateOneRepMax, personalRecords, restAfter, setExerciseName, weekSummary } from "../src/lib/training.ts";
import { usdaPortion } from "../src/lib/usda.ts";

const set = (weight_kg: number, reps: number, name = "Bench") => ({ weight_kg, reps, completed_at: null, workout_exercises: { exercise_name: name } });

test("1RM uses Epley and refuses high rep sets", () => {
  assert.equal(estimateOneRepMax(100, 1), 100);
  assert.equal(estimateOneRepMax(90, 10), 120);
  assert.equal(estimateOneRepMax(50, 20), null);
});
test("records merge the same exercise across sessions", () => {
  const records = personalRecords([{ started_at: "2026-12-01", workout_sets: [set(80, 8)] }, { started_at: "2026-12-08", workout_sets: [set(90, 3, "bench")] }]);
  assert.equal(records.length, 1);
  assert.equal(records[0].heaviest, 90);
  assert.equal(records[0].e1rm, 101.3);
});
test("week summary ignores older and empty sessions", () => {
  const now = new Date(2026, 11, 30, 12);
  const summary = weekSummary([{ started_at: new Date(2026, 11, 29).toISOString(), workout_sets: [set(100, 5)] }, { started_at: new Date(2026, 11, 1).toISOString(), workout_sets: [set(100, 5)] }, { started_at: now.toISOString(), workout_sets: [] }], now);
  assert.deepEqual(summary, { sessions: 1, sets: 1, volumeKg: 500 });
});
test("USDA per-100 g values scale to the serving", () => {
  assert.equal(usdaPortion(30, "g", { calories: 400, protein_g: 20, carbs_g: 50, fat_g: 12 }).calories, 120);
});

test("stored set name wins over the plan row", () => {
  assert.equal(setExerciseName({ exercise_name: "Row", workout_exercises: { exercise_name: "Pulldown" } }), "Row");
  assert.equal(setExerciseName({ workout_exercises: { exercise_name: "Pulldown" } }), "Pulldown");
});
test("superset rests only after its last exercise", () => {
  const list = [{ id: "a", superset_group: 1, rest_seconds: 90 }, { id: "b", superset_group: 1, rest_seconds: 60 }, { id: "c", superset_group: null, rest_seconds: 45 }];
  assert.equal(restAfter(list, "a"), 0);
  assert.equal(restAfter(list, "b"), 60);
  assert.equal(restAfter(list, "c"), 45);
});
test("alternatives share the primary muscle", () => {
  const library = [{ id: "1", name: "Bench", muscle_groups: ["Chest"] }, { id: "2", name: "Push-up", muscle_groups: ["Chest"] }, { id: "3", name: "Squat", muscle_groups: ["Legs"] }];
  assert.deepEqual(alternatives(library, "", "bench").map((item) => item.id), ["2"]);
});
