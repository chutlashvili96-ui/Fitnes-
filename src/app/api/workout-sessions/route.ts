import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type SessionRow = { id: string; workout_id: string | null; started_at: string; completed_at: string | null; notes: string | null; workouts: { title: string } | { title: string }[] | null; workout_sets: { id: string; workout_exercise_id: string | null; set_number: number; reps: number | null; weight_kg: number | null; effort_rating?: number | null; exercise_name?: string | null; completed_at: string | null; workout_exercises?: { exercise_name: string } | null }[] };

const startSchema = z.object({ workout_id: z.string().uuid() });
const finishSchema = z.object({ session_id: z.string().uuid(), notes: z.string().trim().max(1000).optional().default("") });

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to view workout history." }, { status: 401 });
    // Newest columns first; older databases are missing some of them.
    const setColumns = [
      "id,workout_exercise_id,set_number,reps,weight_kg,effort_rating,completed_at,exercise_name,workout_exercises(exercise_name)",
      "id,workout_exercise_id,set_number,reps,weight_kg,effort_rating,completed_at,workout_exercises(exercise_name)",
      "id,workout_exercise_id,set_number,reps,weight_kg,completed_at,workout_exercises(exercise_name)",
    ];
    let rows: SessionRow[] = [];
    for (const [attempt, columns] of setColumns.entries()) {
      const result = await supabase.from("workout_sessions").select(`id,workout_id,started_at,completed_at,notes,workouts(title),workout_sets(${columns})`).eq("user_id", user.id).order("started_at", { ascending: false }).limit(200);
      if (!result.error) { rows = (result.data ?? []) as unknown as SessionRow[]; break; }
      if (attempt === setColumns.length - 1 || !/exercise_name|effort_rating|schema cache/i.test(result.error.message)) throw result.error;
    }
    const sessions = rows.map((session) => ({ ...session, workout_sets: (session.workout_sets ?? []).map((set) => ({ ...set, effort_rating: set.effort_rating ?? null })) }));
    return Response.json({ sessions, active: sessions.find((session) => !session.completed_at) ?? null });
  } catch { return Response.json({ error: "Workout history could not be loaded." }, { status: 500 }); }
}

export async function POST(request: Request) {
  const parsed = startSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Choose a workout to start." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before starting a workout." }, { status: 401 });
    const { data: existing, error: existingError } = await supabase.from("workout_sessions").select("id").eq("user_id", user.id).is("completed_at", null).maybeSingle();
    if (existingError) throw existingError;
    if (existing) return Response.json({ error: "Finish your active workout before starting another." }, { status: 409 });
    const { data: workout, error: workoutError } = await supabase.from("workouts").select("id,title").eq("id", parsed.data.workout_id).eq("user_id", user.id).maybeSingle();
    if (workoutError) throw workoutError;
    if (!workout) return Response.json({ error: "Workout not found." }, { status: 404 });
    const { data, error } = await supabase.from("workout_sessions").insert({ user_id: user.id, workout_id: workout.id }).select("id,workout_id,started_at,completed_at,notes").single();
    if (error) throw error;
    return Response.json({ session: { ...data, workouts: workout, workout_sets: [] } }, { status: 201 });
  } catch { return Response.json({ error: "Workout session could not be started." }, { status: 500 }); }
}

export async function PATCH(request: Request) {
  const parsed = finishSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Workout session is invalid." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before finishing a workout." }, { status: 401 });
    const { data, error } = await supabase.from("workout_sessions").update({ completed_at: new Date().toISOString(), notes: parsed.data.notes || null }).eq("id", parsed.data.session_id).eq("user_id", user.id).is("completed_at", null).select("id,workout_id,started_at,completed_at,notes").maybeSingle();
    if (error) throw error;
    if (!data) return Response.json({ error: "Active workout session not found." }, { status: 404 });
    return Response.json({ session: data });
  } catch { return Response.json({ error: "Workout session could not be completed." }, { status: 500 }); }
}
