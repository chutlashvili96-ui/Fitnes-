// Strength analytics computed only from logged sets.
export type LoggedSet = { reps: number | null; weight_kg: number | null; completed_at: string | null; exercise_name?: string | null; workout_exercises?: { exercise_name: string } | null };
export type LoggedSession = { started_at: string; workout_sets: LoggedSet[] };
export type ExerciseRecord = { name: string; e1rm: number; heaviest: number };

/** Epley estimate. Above 12 reps the formula is too unreliable, so no value is returned. */
export function estimateOneRepMax(weight: number, reps: number): number | null {
  if (!(weight > 0) || !(reps >= 1) || reps > 12) return null;
  return reps === 1 ? weight : Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export function personalRecords(sessions: LoggedSession[]): ExerciseRecord[] {
  const records = new Map<string, ExerciseRecord>();
  for (const session of sessions) for (const set of session.workout_sets) {
    const name = setExerciseName(set);
    const weight = Number(set.weight_kg ?? 0); const reps = set.reps ?? 0;
    if (!name || weight <= 0 || reps < 1) continue;
    const record = records.get(name.toLowerCase()) ?? { name, e1rm: 0, heaviest: 0 };
    record.heaviest = Math.max(record.heaviest, weight);
    record.e1rm = Math.max(record.e1rm, estimateOneRepMax(weight, reps) ?? 0);
    records.set(name.toLowerCase(), record);
  }
  return [...records.values()].sort((a, b) => b.e1rm - a.e1rm || b.heaviest - a.heaviest);
}

export function weekSummary(sessions: LoggedSession[], now = new Date()) {
  const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime();
  const recent = sessions.filter((session) => new Date(session.started_at).getTime() >= since && session.workout_sets.length > 0);
  const sets = recent.flatMap((session) => session.workout_sets);
  return { sessions: recent.length, sets: sets.length, volumeKg: Math.round(sets.reduce((sum, set) => sum + Number(set.weight_kg ?? 0) * (set.reps ?? 0), 0)) };
}

/** Name stored on the set itself, else the name from the plan row (before the migration). */
export function setExerciseName(set: { exercise_name?: string | null; workout_exercises?: { exercise_name: string } | null }) {
  return set.exercise_name ?? set.workout_exercises?.exercise_name ?? null;
}

/** In a superset the rest starts after the last exercise of the group. */
export function restAfter(exercises: { id: string; superset_group?: number | null; rest_seconds: number }[], id: string) {
  const index = exercises.findIndex((exercise) => exercise.id === id);
  const current = exercises[index];
  if (!current) return 0;
  const partnerLater = Boolean(current.superset_group) && exercises.slice(index + 1).some((exercise) => exercise.superset_group === current.superset_group);
  return partnerLater ? 0 : Math.max(0, current.rest_seconds);
}

/** Library exercises that train the same primary muscle group. */
export function alternatives<T extends { id: string; name: string; muscle_groups: string[] }>(library: T[], exerciseId: string, name: string): T[] {
  const current = library.find((item) => item.id === exerciseId) ?? library.find((item) => item.name.toLowerCase() === name.toLowerCase());
  const primary = current?.muscle_groups[0];
  return primary ? library.filter((item) => item.id !== current.id && item.muscle_groups[0] === primary) : [];
}
