import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({ session_id: z.string().uuid(), workout_exercise_id: z.string().uuid(), set_number: z.coerce.number().int().min(1).max(30), reps: z.coerce.number().int().min(0).max(100), weight_kg: z.coerce.number().min(0).max(1000).nullable(), effort_rating: z.coerce.number().int().min(1).max(10).nullable().optional() });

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
    const insert = { user_id: user.id, session_id: session.id, workout_exercise_id: exercise.id, set_number: parsed.data.set_number, reps: parsed.data.reps, weight_kg: parsed.data.weight_kg, effort_rating: parsed.data.effort_rating ?? null, completed_at: new Date().toISOString() };
    const result = await supabase.from("workout_sets").insert(insert).select("id,workout_exercise_id,set_number,reps,weight_kg,effort_rating,completed_at").single();
    let setData;
    if (!result.error) setData = result.data;
    else if (/effort_rating|schema cache/i.test(result.error.message)) {
      const fallback = await supabase.from("workout_sets").insert({ user_id: user.id, session_id: session.id, workout_exercise_id: exercise.id, set_number: parsed.data.set_number, reps: parsed.data.reps, weight_kg: parsed.data.weight_kg, completed_at: new Date().toISOString() }).select("id,workout_exercise_id,set_number,reps,weight_kg,completed_at").single();
      if (fallback.error) throw fallback.error;
      setData = { ...fallback.data, effort_rating: null };
    } else throw result.error;
    return Response.json({ set: setData }, { status: 201 });
  } catch { return Response.json({ error: "Set could not be logged." }, { status: 500 }); }
}

export async function DELETE(request: Request) {
  const id = z.string().uuid().safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return Response.json({ error: "Set id is invalid." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before removing a set." }, { status: 401 });
    const { data: set, error: lookupError } = await supabase.from("workout_sets").select("id,workout_sessions(completed_at)").eq("id", id.data).eq("user_id", user.id).maybeSingle();
    if (lookupError) throw lookupError;
    const session = set?.workout_sessions as unknown as { completed_at: string | null } | null | undefined;
    if (!set || !session || session.completed_at) return Response.json({ error: "Only sets of the active workout can be removed." }, { status: 404 });
    const { error } = await supabase.from("workout_sets").delete().eq("id", set.id).eq("user_id", user.id);
    if (error) throw error;
    return Response.json({ deleted: true });
  } catch { return Response.json({ error: "Set could not be removed." }, { status: 500 }); }
}
