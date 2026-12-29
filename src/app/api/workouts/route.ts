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
  })).min(1).max(30),
});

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
      .select("id,title,scheduled_for,notes,created_at,workout_exercises(id,exercise_name,sort_order,target_sets,target_reps,rest_seconds,technique)")
      .eq("user_id", context.user.id).order("scheduled_for", { ascending: true, nullsFirst: false }).limit(100);
    if (error) throw error;
    return Response.json({ workouts: data ?? [] });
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
      user_id: context.user.id, workout_id: workout.id, ...exercise, exercise_id: exercise.exercise_id ?? null, sort_order,
    }))).select("id,exercise_name,sort_order,target_sets,target_reps,rest_seconds,technique");
    if (exerciseError) {
      await context.supabase.from("workouts").delete().eq("id", workout.id).eq("user_id", context.user.id);
      throw exerciseError;
    }
    return Response.json({ workout: { ...workout, workout_exercises: exerciseRows ?? [] } }, { status: 201 });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    const code = /not configured/i.test(message) ? "supabase_not_configured" : /relation .* does not exist|schema cache/i.test(message) ? "database_migration_missing" : "workout_save_failed";
    return Response.json({ code, error: "Workout could not be saved." }, { status: code === "workout_save_failed" ? 500 : 503 });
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
