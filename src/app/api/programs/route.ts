import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { programs } from "@/lib/programs";

const ids = programs.map((program) => program.id) as [string, ...string[]];
const schema = z.object({
  program: z.enum(ids),
  workouts: z.array(z.object({
    title: z.string().trim().min(1).max(120), scheduled_for: z.string().date(),
    exercises: z.array(z.object({ exercise_name: z.string().trim().min(1).max(120), target_sets: z.number().int().min(1).max(10), target_reps: z.string().min(1).max(30), rest_seconds: z.number().int().min(0).max(900), technique: z.string().max(500) })).min(1).max(12),
  })).min(1).max(7),
});

async function context() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user ? { supabase, user } : null;
}
const unauthorized = () => Response.json({ error: "Sign in to use programs." }, { status: 401 });

export async function GET() {
  try {
    const session = await context();
    if (!session) return unauthorized();
    const { data, error } = await session.supabase.from("workout_plans").select("id,title,goal,created_at").eq("user_id", session.user.id).eq("status", "active").in("goal", ids).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    return Response.json({ active: data });
  } catch { return Response.json({ error: "Programs could not be loaded." }, { status: 500 }); }
}

/** The program id is kept in `goal`; its week becomes ordinary workouts linked by plan_id. */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Program is invalid." }, { status: 400 });
  try {
    const session = await context();
    if (!session) return unauthorized();
    const { supabase, user } = session;
    const { data: plan, error } = await supabase.from("workout_plans").insert({ user_id: user.id, title: parsed.data.program, goal: parsed.data.program }).select("id,title,goal,created_at").single();
    if (error) throw error;
    try {
      for (const { exercises, ...workout } of parsed.data.workouts) {
        const inserted = await supabase.from("workouts").insert({ ...workout, user_id: user.id, plan_id: plan.id, notes: "FORM AI" }).select("id").single();
        if (inserted.error) throw inserted.error;
        const rows = await supabase.from("workout_exercises").insert(exercises.map((exercise, sort_order) => ({ ...exercise, sort_order, user_id: user.id, workout_id: inserted.data.id })));
        if (rows.error) throw rows.error;
      }
    } catch (cause) {
      await supabase.from("workouts").delete().eq("plan_id", plan.id).eq("user_id", user.id);
      await supabase.from("workout_plans").delete().eq("id", plan.id).eq("user_id", user.id);
      throw cause;
    }
    const archived = await supabase.from("workout_plans").update({ status: "archived" }).eq("user_id", user.id).eq("status", "active").neq("id", plan.id);
    if (archived.error) throw archived.error;
    return Response.json({ active: plan }, { status: 201 });
  } catch { return Response.json({ error: "Program could not be started." }, { status: 500 }); }
}

export async function DELETE() {
  try {
    const session = await context();
    if (!session) return unauthorized();
    // Workouts stay in the list; only the program stops being active.
    const { error } = await session.supabase.from("workout_plans").update({ status: "archived" }).eq("user_id", session.user.id).eq("status", "active");
    if (error) throw error;
    return Response.json({ stopped: true });
  } catch { return Response.json({ error: "Program could not be stopped." }, { status: 500 }); }
}
