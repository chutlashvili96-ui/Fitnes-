import { Type } from "@google/genai";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generateStructured } from "@/lib/ai/gemini";
import { candidates, generateWorkout, muscleStats, groupStat, planItem, checkInState, type EngineProfile, type EngineSession } from "@/lib/coach-engine";
import { regions, groupOf, type MuscleGroup } from "@/lib/muscles";

const groups = [...new Set(regions.map(groupOf))] as [MuscleGroup, ...MuscleGroup[]];
const requestSchema = z.object({ group: z.enum(groups), focus: z.enum(regions).optional(), language: z.enum(["en", "ka", "de"]).default("en") });
const answerSchema = z.object({ reason: z.string().max(600), exercises: z.array(z.object({ slug: z.string(), sets: z.number().int().min(1).max(6) })).min(2).max(6) });

/** AI picks from the engine's safe candidates; loads and limits always come from the engine. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Choose a muscle group." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before generating a workout." }, { status: 401 });
    const { data: preferences, error: preferenceError } = await supabase.from("user_preferences").select("ai_data_consent_at").eq("user_id", user.id).maybeSingle();
    if (preferenceError) throw preferenceError;
    if (!preferences?.ai_data_consent_at) return Response.json({ code: "ai_consent_required" }, { status: 403 });
    const { data: allowed, error: limitError } = await supabase.rpc("consume_ai_request_limit");
    if (limitError) throw limitError;
    if (!allowed) return Response.json({ code: "ai_limit" }, { status: 429 });

    const [profileResult, sessionResult, recoveryResult] = await Promise.all([
      supabase.from("profiles").select("goal,experience,training_days,training_location,equipment,injuries,limitations,preferred_exercises,disliked_exercises").eq("id", user.id).maybeSingle(),
      supabase.from("workout_sessions").select("started_at,completed_at,workout_sets(reps,weight_kg,effort_rating,completed_at,exercise_name,workout_exercises(exercise_name))").eq("user_id", user.id).order("started_at", { ascending: false }).limit(100),
      supabase.from("recovery_logs").select("logged_on,fatigue,soreness,sleep_hours,pain_reported").eq("user_id", user.id).order("logged_on", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (profileResult.error || sessionResult.error) throw profileResult.error ?? sessionResult.error;
    const profile = (profileResult.data ?? {}) as EngineProfile;
    const sessions = (sessionResult.data ?? []) as unknown as EngineSession[];
    const checkIn = recoveryResult.data ?? null;
    const { group, focus, language } = parsed.data;
    const base = generateWorkout(group, sessions, profile, { focus, checkIn });
    const pool = candidates(group, sessions, profile, { focus }).slice(0, 14);
    if (base.items.length < 2 || pool.length < 2) return Response.json({ plan: base, source: "engine" });
    const stat = groupStat(muscleStats(sessions), group);
    const raw = await generateStructured<unknown>(
      `You are a careful strength coach. Choose ${base.items.length} exercises for ${group}${focus ? ` with emphasis on ${focus}` : ""}, only from the candidate slugs, ordered compound first. Do not repeat what the athlete did last time unless it is the main lift. Give sets per exercise (at most ${base.light ? 2 : 4}) and one short reason in language code ${language} that refers only to the data below. Never diagnose and never suggest weights. Goal and experience: ${profile.goal ?? "unknown"}, ${profile.experience ?? "unknown"}. Muscle data: ${JSON.stringify(stat)}. Candidates: ${JSON.stringify(pool.map((e) => ({ slug: e.slug, primary: e.primary, equipment: e.equipment, compound: e.compound })))}.`,
      { type: Type.OBJECT, required: ["reason", "exercises"], properties: { reason: { type: Type.STRING }, exercises: { type: Type.ARRAY, items: { type: Type.OBJECT, required: ["slug", "sets"], properties: { slug: { type: Type.STRING }, sets: { type: Type.INTEGER } } } } } },
      undefined, { fast: true },
    );
    const answer = answerSchema.safeParse(raw);
    const slugs = answer.success ? answer.data.exercises.map((item) => item.slug) : [];
    if (!answer.success || new Set(slugs).size !== slugs.length || slugs.some((slug) => !pool.some((e) => e.slug === slug))) return Response.json({ plan: base, source: "engine" });
    const state = { light: base.light, tired: checkInState(checkIn).tired };
    const items = answer.data.exercises.slice(0, base.items.length).map(({ slug, sets }) => {
      const item = planItem(pool.find((e) => e.slug === slug)!, group, sessions, profile, state);
      return { ...item, sets: Math.max(2, Math.min(sets, base.light ? 2 : 4)) };
    });
    return Response.json({ plan: { ...base, items }, reason: answer.data.reason, source: "ai" });
  } catch {
    return Response.json({ code: "ai_unavailable" }, { status: 503 });
  }
}
