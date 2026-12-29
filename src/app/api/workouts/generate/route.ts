import { Type } from "@google/genai";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generateStructured } from "@/lib/ai/gemini";

const outputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  exercises: z.array(z.object({ exercise_id: z.string().uuid(), target_sets: z.number().int().min(1).max(6), target_reps: z.string().min(1).max(24), rest_seconds: z.number().int().min(30).max(300), technique: z.string().max(500) })).min(3).max(10),
});

export async function POST() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before generating a workout." }, { status: 401 });
    const { data: preferences, error: preferenceError } = await supabase.from("user_preferences").select("language,ai_data_consent_at").eq("user_id", user.id).maybeSingle();
    if (preferenceError) throw preferenceError;
    if (!preferences?.ai_data_consent_at) return Response.json({ code: "ai_consent_required", error: "AI data consent is required." }, { status: 403 });
    const { data: allowed, error: limitError } = await supabase.rpc("consume_ai_request_limit");
    if (limitError) throw limitError;
    if (!allowed) return Response.json({ error: "AI request limit reached. Try again later." }, { status: 429 });
    const [{ data: profile, error: profileError }, { data: library, error: libraryError }] = await Promise.all([
      supabase.from("profiles").select("display_name,age,goal,experience,activity_level,training_days,training_location,equipment,injuries,limitations").eq("id", user.id).maybeSingle(),
      supabase.from("exercises").select("id,name,description,muscle_groups,equipment,difficulty").or(`user_id.is.null,user_id.eq.${user.id}`).limit(300),
    ]);
    if (profileError || libraryError) throw profileError ?? libraryError;
    if (!profile) return Response.json({ code: "profile_missing", error: "Complete your profile before generating a personalized workout." }, { status: 400 });
    if (!library?.length) return Response.json({ error: "Exercise library is unavailable." }, { status: 503 });
    const recoveryResult = await supabase.from("recovery_logs").select("fatigue,soreness,sleep_hours,pain_reported,notes").eq("user_id", user.id).order("logged_on", { ascending: false }).limit(1).maybeSingle();
    const recoveryMissing = recoveryResult.error && /recovery_logs|schema cache/i.test(recoveryResult.error.message);
    if (recoveryResult.error && !recoveryMissing) throw recoveryResult.error;
    const recovery = recoveryMissing ? null : recoveryResult.data;
    const prompt = `Create one practical strength or general fitness workout for this user. Reply in language ${preferences.language ?? "en"}. Use only exercise IDs in the supplied library and return 3 to 10 exercises. Adapt difficulty, location, available equipment, goals, and physical limitations. Avoid exercises that conflict with listed injuries or limitations. Use the user's latest recovery report when available: if pain is reported, avoid movements that could aggravate it and explain caution; if fatigue or soreness is high or sleep is low, reduce volume or suggest a recovery session. Never diagnose. If limitations make a safe suggestion uncertain, choose gentle low-risk movements and say so in technique notes. Provide sensible sets, reps, and rest; do not prescribe maximal lifting. Generate only a draft; the user will review it. Profile: ${JSON.stringify(profile)}. Latest user-reported recovery: ${JSON.stringify(recovery)}. Available exercises: ${JSON.stringify(library)}.`;
    const raw = await generateStructured<unknown>(prompt, {
      type: Type.OBJECT,
      properties: { title: { type: Type.STRING }, exercises: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: {
        exercise_id: { type: Type.STRING }, target_sets: { type: Type.INTEGER }, target_reps: { type: Type.STRING }, rest_seconds: { type: Type.INTEGER }, technique: { type: Type.STRING },
      }, required: ["exercise_id", "target_sets", "target_reps", "rest_seconds", "technique"] } },
      }, required: ["title", "exercises"],
    });
    const parsed = outputSchema.safeParse(raw);
    if (!parsed.success) return Response.json({ error: "The workout draft could not be validated." }, { status: 502 });
    const allowedExercises = new Set(library.map((exercise) => exercise.id));
    if (parsed.data.exercises.some((exercise) => !allowedExercises.has(exercise.exercise_id))) return Response.json({ error: "The workout included an unavailable exercise. Generate it again." }, { status: 502 });
    const exercisesById = new Map(library.map((exercise) => [exercise.id, exercise]));
    return Response.json({ workout: { title: parsed.data.title, exercises: parsed.data.exercises.map((exercise) => ({ ...exercise, exercise_name: exercisesById.get(exercise.exercise_id)?.name })) }, estimate_note: "Review this AI generated draft for comfort and safety before saving or performing it." });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    if (/not configured/i.test(message)) return Response.json({ error: message }, { status: 503 });
    if (/503|unavailable|overloaded|temporar/i.test(message)) return Response.json({ code: "ai_temporarily_unavailable", error: "The AI service is temporarily busy. Please try again in a minute." }, { status: 503, headers: { "Retry-After": "30" } });
    return Response.json({ error: "Workout generation is temporarily unavailable." }, { status: 502 });
  }
}
