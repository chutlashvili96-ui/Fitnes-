import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({ session_id: z.string().uuid(), workout_exercise_id: z.string().uuid(), set_number: z.coerce.number().int().min(1).max(30), reps: z.coerce.number().int().min(0).max(100), weight_kg: z.coerce.number().min(0).max(1000).nullable() });

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter valid set details." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before logging a set." }, { status: 401 });
    const { data: session, error: sessionError } = await supabase.from("workout_sessions").select("id,workout_id,completed_at").eq("id", parsed.data.session_id).eq("user_id", user.id).maybeSingle();
    if (sessionError) throw sessionError;
    if (!session || session.completed_at) return Response.json({ error: "Active workout session not found." }, { status: 404 });
    const { data: exercise, error: exerciseError } = await supabase.from("workout_exercises").select("id").eq("id", parsed.data.workout_exercise_id).eq("workout_id", session.workout_id).eq("user_id", user.id).maybeSingle();
    if (exerciseError) throw exerciseError;
    if (!exercise) return Response.json({ error: "Exercise does not belong to this workout." }, { status: 400 });
    const { data, error } = await supabase.from("workout_sets").insert({ user_id: user.id, session_id: session.id, workout_exercise_id: exercise.id, set_number: parsed.data.set_number, reps: parsed.data.reps, weight_kg: parsed.data.weight_kg, completed_at: new Date().toISOString() }).select("id,workout_exercise_id,set_number,reps,weight_kg,completed_at").single();
    if (error) throw error;
    return Response.json({ set: data }, { status: 201 });
  } catch { return Response.json({ error: "Set could not be logged." }, { status: 500 }); }
}
