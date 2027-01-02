import assert from "node:assert/strict";
import { test } from "node:test";
import { planSchedule, splitFor, spreadWeekdays, weekdayOf } from "../src/lib/week-planner.ts";

const profile = { experience: "intermediate", goal: "muscle_gain", training_location: "gym" };

test("splits follow the number of training days", () => {
  assert.deepEqual(splitFor(3, profile), ["push", "pull", "legs"]);
  assert.deepEqual(splitFor(4, profile), ["upper", "lower", "upper", "lower"]);
  assert.deepEqual(splitFor(3, { experience: "beginner" }), ["full", "full", "full"]);
  assert.equal(splitFor(7, profile).at(-1), "core");
});

test("the schedule lands on the chosen weekdays, without repeating an exercise inside a session", () => {
  const plan = planSchedule({ weekdays: [0, 2, 4, 5], weeks: 2, start: new Date(2027, 0, 2), sessions: [], profile });
  assert.equal(plan.length, 8);
  for (const session of plan) {
    assert.ok([0, 2, 4, 5].includes(weekdayOf(new Date(`${session.date}T12:00:00`))));
    assert.equal(new Set(session.items.map((item) => item.slug)).size, session.items.length);
    assert.ok(session.items.length >= 5);
  }
  // Both upper-body days of one week differ; the second week repeats the first so loads can progress.
  assert.notDeepEqual(plan[0]!.items.map((item) => item.slug), plan[2]!.items.map((item) => item.slug));
  assert.equal(new Set(plan.map((session) => session.date)).size, 8);
});

test("a whole week gives seven sessions and no days gives none", () => {
  assert.equal(planSchedule({ weekdays: spreadWeekdays(7, 5), weeks: 1, start: new Date(2027, 0, 2), sessions: [], profile }).length, 7);
  assert.deepEqual(planSchedule({ weekdays: [], weeks: 1, start: new Date(), sessions: [], profile }), []);
});
