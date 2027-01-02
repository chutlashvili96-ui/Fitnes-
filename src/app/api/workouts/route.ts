import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const workoutSchema = z.object({
  title: z.string().trim().min(1).max(120),
  scheduled_for: z.string().date().nullable(),
  notes: z.string().trim().max(1000).optional().default(""),
  exercises: z.array(z.object({
    exercise_id: z.string().uuid().nullable().optional(),
    exercise_name: z.string().trim().min(1).max(120),
    target_sets: z.coerce.number().int().min(1).max(20),
    target_reps: z.string().trim().min(1).max(30),
    rest_seconds: z.coerce.number().int().min(0).max(900),
    technique: z.string().trim().max(500).optional().default(""),
    id: z.string().uuid().optional(),
    superset_group: z.coerce.number().int().min(1).max(3).nullable().optional(),
  })).min(1).max(30),
});

type ExerciseInput = z.infer<typeof workoutSchema>["exercises"][number];

// superset_group is sent only when set, so saving keeps working before the migration.
function toRow(exercise: ExerciseInput, sort_order: number) {
  const { id, superset_group, exercise_id, ...rest } = exercise;
  void id;
  return { ...rest, exercise_id: exercise_id ?? null, sort_order, ...(superset_group ? { superset_group } : {}) };
}

const missingMigration = (message: string) => /superset_group|exercise_name/i.test(message) && /column|schema cache/i.test(message);

async function getUserClient() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user ? { supabase, user } : null;
}

export async function GET() {
  try {
    const context = await getUserClient();
    if (!context) return Response.json({ error: "Sign in to view workouts." }, { status: 401 });
    const { data, error } = await context.supabase.from("workouts")
      .select("id,title,scheduled_for,notes,created_at,workout_exercises(*)")
      .eq("user_id", context.user.id).order("scheduled_for", { ascending: false, nullsFirst: true }).limit(300);
    if (error) throw error;
    // The newest 300 are read, then shown oldest date first as before.
    const dated = (data ?? []).filter((row) => row.scheduled_for).reverse();
    return Response.json({ workouts: [...dated, ...(data ?? []).filter((row) => !row.scheduled_for)] });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    const code = /not configured/i.test(message) ? "supabase_not_configured" : /relation .* does not exist|schema cache/i.test(message) ? "database_migration_missing" : "workouts_unavailable";
    return Response.json({ code, error: "Workouts could not be loaded." }, { status: code === "workouts_unavailable" ? 500 : 503 });
  }
}

export async function POST(request: Request) {
  const parsed = workoutSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Add a workout title and at least one valid exercise." }, { status: 400 });
  try {
    const context = await getUserClient();
    if (!context) return Response.json({ error: "Sign in before saving a workout." }, { status: 401 });
    const { exercises, ...workoutInput } = parsed.data;
    const { data: workout, error } = await context.supabase.from("workouts").insert({
      user_id: context.user.id, title: workoutInput.title, scheduled_for: workoutInput.scheduled_for,
      notes: workoutInput.notes || null,
    }).select("id,title,scheduled_for,notes,created_at").single();
    if (error) throw error;
    const { data: exerciseRows, error: exerciseError } = await context.supabase.from("workout_exercises").insert(exercises.map((exercise, sort_order) => ({
      ...toRow(exercise, sort_order), user_id: context.user.id, workout_id: workout.id,
    }))).select("*");
    if (exerciseError) {
      await context.supabase.from("workouts").delete().eq("id", workout.id).eq("user_id", context.user.id);
      throw exerciseError;
    }
    return Response.json({ workout: { ...workout, workout_exercises: exerciseRows ?? [] } }, { status: 201 });
  } catch (cause) {
    const message = (cause as { message?: string } | null)?.message ?? "";
    const code = /not configured/i.test(message) ? "supabase_not_configured" : missingMigration(message) || /relation .* does not exist|schema cache/i.test(message) ? "database_migration_missing" : "workout_save_failed";
    return Response.json({ code, error: "Workout could not be saved." }, { status: code === "workout_save_failed" ? 500 : 503 });
  }
}

export async function PUT(request: Request) {
  const id = z.string().uuid().safeParse(new URL(request.url).searchParams.get("id"));
  const parsed = workoutSchema.safeParse(await request.json().catch(() => null));
  if (!id.success || !parsed.success) return Response.json({ error: "Add a workout title and at least one valid exercise." }, { status: 400 });
  try {
    const context = await getUserClient();
    if (!context) return Response.json({ error: "Sign in before saving a workout." }, { status: 401 });
    const { supabase, user } = context;
    const { data: workout, error: lookupError } = await supabase.from("workouts").select("id,workout_exercises(*)").eq("id", id.data).eq("user_id", user.id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!workout) return Response.json({ error: "Workout not found." }, { status: 404 });
    const { data: active, error: activeError } = await supabase.from("workout_sessions").select("id").eq("user_id", user.id).eq("workout_id", workout.id).is("completed_at", null).limit(1);
    if (activeError) throw activeError;
    if (active?.length) return Response.json({ error: "Finish the active workout before editing it." }, { status: 409 });

    const current = (workout.workout_exercises ?? []) as { id: string; exercise_name: string; superset_group?: number | null }[];
    const hasSupersetColumn = current.some((row) => "superset_group" in row);
    // A renamed row is a different exercise: it gets a new row so logged sets keep their meaning.
    const kept = new Map<number, string>();
    parsed.data.exercises.forEach((exercise, index) => {
      const row = current.find((item) => item.id === exercise.id);
      if (row && row.exercise_name === exercise.exercise_name && !Array.from(kept.values()).includes(row.id)) kept.set(index, row.id);
    });
    const removed = current.filter((row) => !Array.from(kept.values()).includes(row.id)).map((row) => row.id);
    if (removed.length) {
      const { data: logged, error: loggedError } = await supabase.from("workout_sets").select("id").eq("user_id", user.id).in("workout_exercise_id", removed).limit(1);
      if (loggedError) throw loggedError;
      if (logged?.length) {
        // Without the stored set name, removing the row would erase it from the history.
        const probe = await supabase.from("workout_sets").select("exercise_name").limit(1);
        if (probe.error) return Response.json({ code: "database_migration_missing", error: "Apply the latest Supabase migration before replacing an exercise that has history." }, { status: 409 });
      }
    }

    for (const [index, exercise] of parsed.data.exercises.entries()) {
      const rowId = kept.get(index);
      const row = { ...toRow(exercise, index), ...(hasSupersetColumn ? { superset_group: exercise.superset_group ?? null } : {}) };
      const { error } = rowId
        ? await supabase.from("workout_exercises").update(row).eq("id", rowId).eq("user_id", user.id)
        : await supabase.from("workout_exercises").insert({ ...row, user_id: user.id, workout_id: workout.id });
      if (error) throw error;
    }
    if (removed.length) {
      const { error } = await supabase.from("workout_exercises").delete().in("id", removed).eq("user_id", user.id);
      if (error) throw error;
    }
    const { error } = await supabase.from("workouts").update({ title: parsed.data.title, scheduled_for: parsed.data.scheduled_for }).eq("id", workout.id).eq("user_id", user.id);
    if (error) throw error;
    return Response.json({ saved: true });
  } catch (cause) {
    const message = (cause as { message?: string } | null)?.message ?? "";
    if (missingMigration(message)) return Response.json({ code: "database_migration_missing", error: "Apply the latest Supabase migration to use supersets." }, { status: 503 });
    return Response.json({ error: "Workout could not be saved." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!z.string().uuid().safeParse(id).success) return Response.json({ error: "Workout id is invalid." }, { status: 400 });
  try {
    const context = await getUserClient();
    if (!context) return Response.json({ error: "Sign in before removing a workout." }, { status: 401 });
    const { error } = await context.supabase.from("workouts").delete().eq("id", id).eq("user_id", context.user.id);
    if (error) throw error;
    return Response.json({ deleted: true });
  } catch { return Response.json({ error: "Workout could not be removed." }, { status: 500 }); }
}
