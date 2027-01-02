import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const GOAL = "calendar";
const schema = z.object({
  from: z.string().date(),
  replace: z.boolean(),
  workouts: z.array(z.object({
    title: z.string().trim().min(1).max(120), scheduled_for: z.string().date(),
    exercises: z.array(z.object({ exercise_name: z.string().trim().min(1).max(120), target_sets: z.number().int().min(1).max(10), target_reps: z.string().min(1).max(30), rest_seconds: z.number().int().min(0).max(900), technique: z.string().max(500) })).min(1).max(12),
  })).min(1).max(28),
});

/** Puts dated workouts on the calendar. With `replace`, upcoming calendar workouts that were never started make way. */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "The plan is invalid." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to plan workouts." }, { status: 401 });
    const { data: plan, error } = await supabase.from("workout_plans").insert({ user_id: user.id, title: GOAL, goal: GOAL }).select("id").single();
    if (error) throw error;
    const created: string[] = [];
    try {
      for (const { exercises, ...workout } of parsed.data.workouts) {
        const inserted = await supabase.from("workouts").insert({ ...workout, user_id: user.id, plan_id: plan.id, notes: "FORM AI" }).select("id").single();
        if (inserted.error) throw inserted.error;
        created.push(inserted.data.id);
        const rows = await supabase.from("workout_exercises").insert(exercises.map((exercise, sort_order) => ({ ...exercise, sort_order, user_id: user.id, workout_id: inserted.data.id })));
        if (rows.error) throw rows.error;
      }
    } catch (cause) {
      if (created.length) await supabase.from("workouts").delete().in("id", created).eq("user_id", user.id);
      await supabase.from("workout_plans").delete().eq("id", plan.id).eq("user_id", user.id);
      throw cause;
    }
    // The new plan is saved. Clearing the old one is best effort and never touches trained workouts.
    let replaced = 0;
    if (parsed.data.replace) {
      const older = await supabase.from("workout_plans").select("id").eq("user_id", user.id).eq("goal", GOAL).neq("id", plan.id);
      const planIds = (older.data ?? []).map((row) => row.id);
      if (planIds.length) {
        const upcoming = await supabase.from("workouts").select("id").eq("user_id", user.id).in("plan_id", planIds).gte("scheduled_for", parsed.data.from);
        const ids = (upcoming.data ?? []).map((row) => row.id);
        if (ids.length) {
          const started = await supabase.from("workout_sessions").select("workout_id").eq("user_id", user.id).in("workout_id", ids);
          if (!started.error) {
            const keep = new Set((started.data ?? []).map((row) => row.workout_id));
            const removable = ids.filter((id) => !keep.has(id));
            if (removable.length) { const removed = await supabase.from("workouts").delete().in("id", removable).eq("user_id", user.id); if (!removed.error) replaced = removable.length; }
          }
        }
      }
    }
    return Response.json({ added: created.length, replaced }, { status: 201 });
  } catch { return Response.json({ error: "The plan could not be saved." }, { status: 500 }); }
}
