import { z } from "zod";
import { Type } from "@google/genai";
import { muscleStats, type EngineSession } from "@/lib/coach-engine";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generateStructured } from "@/lib/ai/gemini";

const requestSchema = z.object({
  message: z.string().trim().min(1).max(3000),
  language: z.enum(["en", "ka", "de"]).optional(),
  deep: z.boolean().optional(),
  conversation_id: z.string().uuid().nullable().optional(),
  day: z.object({ date: z.string().date(), from: z.string().datetime(), to: z.string().datetime() }).optional(),
});
const suggestedWorkoutSchema = z.object({
  title: z.string().trim().min(1).max(120),
  exercises: z.array(z.object({ exercise_id: z.string().uuid(), target_sets: z.number().int().min(1).max(6), target_reps: z.string().min(1).max(24), rest_seconds: z.number().int().min(30).max(300), technique: z.string().max(500) })).min(3).max(10),
});
const planRequestSchema = z.object({ days_per_week: z.number().int().min(0).max(7), weekdays: z.array(z.number().int().min(0).max(6)).max(7), weeks: z.number().int().min(0).max(4) });
const replySchema = z.object({ plan_request: planRequestSchema.optional().catch(undefined), answer: z.string(), context_used: z.array(z.string()), needs_professional_assessment: z.boolean(), suggested_workout: z.object({ available: z.boolean(), title: z.string(), exercises: z.array(z.object({ exercise_id: z.string(), target_sets: z.number(), target_reps: z.string(), rest_seconds: z.number(), technique: z.string() })) }) });

export async function GET(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to open your coach." }, { status: 401 });
    const { data: preferences, error: preferenceError } = await supabase.from("user_preferences").select("ai_data_consent_at").eq("user_id", user.id).maybeSingle();
    if (preferenceError) throw preferenceError;
    const list = (columns: string) => supabase.from("ai_conversations").select(columns).eq("user_id", user.id).order("updated_at", { ascending: false }).limit(60);
    let result = await list("id,title,created_at,updated_at,closed_at");
    // Closing chats needs the closed_at migration; without it the list still loads and the button stays hidden.
    const canClose = !(result.error && /closed_at/i.test(result.error.message));
    if (!canClose) result = await list("id,title,created_at,updated_at");
    if (result.error) throw result.error;
    const conversations = result.data as unknown as { id: string }[];
    const conversationId = new URL(request.url).searchParams.get("conversation_id");
    let messages: unknown[] = [];
    if (conversationId) {
      const ownsConversation = (conversations ?? []).some((conversation) => conversation.id === conversationId);
      if (!ownsConversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
      const { data, error: messageError } = await supabase.from("ai_messages").select("id,role,content,context_labels,created_at").eq("user_id", user.id).eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(200);
      if (messageError) throw messageError;
      messages = data ?? [];
    }
    return Response.json({ conversations: conversations ?? [], messages, consented: Boolean(preferences?.ai_data_consent_at), canClose });
  } catch {
    return Response.json({ error: "Coach conversations could not be loaded." }, { status: 500 });
  }
}

const closeSchema = z.object({ id: z.string().uuid(), closed: z.boolean() });

export async function PATCH(request: Request) {
  const parsed = closeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Conversation id is invalid." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to manage your chats." }, { status: 401 });
    const { data, error } = await supabase.from("ai_conversations").update({ closed_at: parsed.data.closed ? new Date().toISOString() : null }).eq("id", parsed.data.id).eq("user_id", user.id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return Response.json({ error: "Conversation not found." }, { status: 404 });
    return Response.json({ id: data.id, closed: parsed.data.closed });
  } catch { return Response.json({ error: "The chat could not be updated." }, { status: 500 }); }
}

export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter a message of up to 3,000 characters." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to use your personal coach." }, { status: 401 });
    const { data: preferences, error: preferenceError } = await supabase.from("user_preferences").select("language,ai_data_consent_at").eq("user_id", user.id).maybeSingle();
    if (preferenceError) throw preferenceError;
    if (!preferences?.ai_data_consent_at) return Response.json({ code: "ai_consent_required", error: "Review and accept AI data processing in your profile before using the coach." }, { status: 403 });
    const { data: allowed, error: limitError } = await supabase.rpc("consume_ai_request_limit");
    if (limitError) throw limitError;
    if (!allowed) return Response.json({ error: "You have reached the coach limit for this hour. Please try again later." }, { status: 429 });

    const { data: profile, error: profileError } = await supabase.from("profiles").select("display_name,age,sex,height_cm,current_weight_kg,target_weight_kg,goal,experience,activity_level,training_days,training_location,equipment,injuries,limitations").eq("id", user.id).maybeSingle();
    if (profileError) throw profileError;
    // The browser sends its local day; UTC is only a fallback.
    const today = parsed.data.day?.date ?? new Date().toISOString().slice(0, 10);
    const dayFrom = parsed.data.day?.from ?? `${today}T00:00:00.000Z`;
    const dayTo = parsed.data.day?.to ?? new Date(Date.parse(dayFrom) + 86400000).toISOString();
    const [workoutResult, mealResult, progressResult, waterResult, preferenceResult, recoveryResult, planResult, libraryResult] = await Promise.all([
      supabase.from("workout_sessions").select("started_at,completed_at,workouts(title),workout_sets(set_number,reps,weight_kg,completed_at)").eq("user_id", user.id).order("started_at", { ascending: false }).limit(12),
      supabase.from("meals").select("name,eaten_at,meal_items(food_name,quantity_g,calories,protein_g,carbs_g,fat_g,is_estimate)").eq("user_id", user.id).gte("eaten_at", dayFrom).lt("eaten_at", dayTo).order("eaten_at", { ascending: false }).limit(20),
      supabase.from("progress_entries").select("measured_at,weight_kg,waist_cm,chest_cm,hips_cm").eq("user_id", user.id).order("measured_at", { ascending: false }).limit(12),
      supabase.from("water_logs").select("amount_ml").eq("user_id", user.id).eq("logged_on", today),
      supabase.from("user_preferences").select("dietary_preferences,allergies,food_restrictions,disliked_foods").eq("user_id", user.id).maybeSingle(),
      supabase.from("recovery_logs").select("logged_on,fatigue,soreness,sleep_hours,pain_reported,notes").eq("user_id", user.id).order("logged_on", { ascending: false }).limit(7),
      supabase.from("workouts").select("id,title,scheduled_for,workout_exercises(id,exercise_id,exercise_name,target_sets,target_reps,rest_seconds)").eq("user_id", user.id).or(`scheduled_for.is.null,scheduled_for.gte.${today}`).order("scheduled_for", { ascending: true, nullsFirst: false }).limit(12),
      supabase.from("exercises").select("id,name,description,muscle_groups,equipment,difficulty").or(`user_id.is.null,user_id.eq.${user.id}`).limit(300),
    ]);
    const recentWorkouts = workoutResult.data ?? [];
    const recentMeals = mealResult.data ?? [];
    const progress = progressResult.data ?? [];
    const waterConsumedMl = (waterResult.data ?? []).reduce((sum, row) => sum + Number(row.amount_ml), 0);
    const foodPreferences = preferenceResult.data ?? null;
    const recovery = recoveryResult.data ?? [];
    const recoverySchemaMissing = recoveryResult.error && /recovery_logs|schema cache/i.test(recoveryResult.error.message);
    const currentWorkouts = planResult.data ?? [];
    const exerciseLibrary = libraryResult.data ?? [];
    if (workoutResult.error || mealResult.error || progressResult.error || waterResult.error || preferenceResult.error || planResult.error || libraryResult.error || (recoveryResult.error && !recoverySchemaMissing)) throw new Error("Could not load saved user context.");
    const setHistory = await supabase.from("workout_sessions").select("started_at,completed_at,workout_sets(reps,weight_kg,effort_rating,completed_at,exercise_name,workout_exercises(exercise_name))").eq("user_id", user.id).order("started_at", { ascending: false }).limit(60);
    let estimatedTargets: { calories: number; protein_g: number; carbs_g: number; fat_g: number } | null = null;
    if (profile && Number(profile.age) >= 18 && Number(profile.current_weight_kg) > 0 && Number(profile.height_cm) > 0 && (profile.sex === "female" || profile.sex === "male")) {
      const weight = Number(profile.current_weight_kg);
      const bmr = Math.round(10 * weight + 6.25 * Number(profile.height_cm) - 5 * Number(profile.age) + (profile.sex === "male" ? 5 : -161));
      const factor = ({ sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 } as Record<string, number>)[profile.activity_level ?? "moderate"] ?? 1.55;
      const calories = Math.round((bmr * factor * (profile.goal === "fat_loss" ? 0.85 : profile.goal === "muscle_gain" ? 1.08 : 1)) / 10) * 10;
      const protein_g = Math.round(weight * (profile.goal === "general_fitness" || profile.goal === "strength" ? 1.6 : 1.8) / 5) * 5;
      const fat_g = Math.round(calories * 0.25 / 9 / 5) * 5;
      estimatedTargets = { calories, protein_g, fat_g, carbs_g: Math.max(0, Math.round((calories - protein_g * 4 - fat_g * 9) / 20) * 5) };
    }

    // Sums are done here so the model quotes numbers instead of adding them up itself.
    const eaten = recentMeals.flatMap((meal) => meal.meal_items ?? []).reduce((sum, item) => ({ calories: sum.calories + Number(item.calories ?? 0), protein_g: sum.protein_g + Number(item.protein_g ?? 0), carbs_g: sum.carbs_g + Number(item.carbs_g ?? 0), fat_g: sum.fat_g + Number(item.fat_g ?? 0) }), { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
    const total = Object.fromEntries(Object.entries(eaten).map(([key, value]) => [key, Math.round(value)])) as typeof eaten;
    const remaining = estimatedTargets ? { calories: estimatedTargets.calories - total.calories, protein_g: estimatedTargets.protein_g - total.protein_g, carbs_g: estimatedTargets.carbs_g - total.carbs_g, fat_g: estimatedTargets.fat_g - total.fat_g } : null;

    let conversationId = parsed.data.conversation_id ?? null;
    if (conversationId) {
      const { data: owned } = await supabase.from("ai_conversations").select("id").eq("id", conversationId).eq("user_id", user.id).maybeSingle();
      if (!owned) return Response.json({ error: "Conversation not found." }, { status: 404 });
    } else {
      const title = parsed.data.message.slice(0, 80);
      const { data: conversation, error } = await supabase.from("ai_conversations").insert({ user_id: user.id, title }).select("id").single();
      if (error) throw error;
      conversationId = conversation.id;
    }
    const { data: history, error: historyError } = await supabase.from("ai_messages").select("role,content").eq("user_id", user.id).eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(12);
    if (historyError) throw historyError;
    const { error: userMessageError } = await supabase.from("ai_messages").insert({ user_id: user.id, conversation_id: conversationId, role: "user", content: parsed.data.message });
    if (userMessageError) throw userMessageError;

    const language = parsed.data.language ?? preferences?.language ?? "en";
    const muscleSummary = Object.values(muscleStats((setHistory.data ?? []) as unknown as EngineSession[])).filter((stat) => stat.lastTrained).map(({ region, status, sets7d, lastTrained, progression }) => ({ region, status, sets7d, lastTrained, progression }));
    const languageName = ({ ka: "Georgian (ქართული): natural, grammatically correct everyday Georgian, no transliterated or word-for-word English phrases", de: "German", en: "English" } as Record<string, string>)[language] ?? language;
    const coaching = `How to answer: start with the direct answer to the question, then the reason in one or two sentences, then the next concrete step. Use this person's own numbers (loads, sets, remaining macros) instead of generic advice. When suggesting loads, progress from the logged sets: add a little weight or a rep only after the target reps were completed. Typical evidence-based ranges: about 10–20 hard sets per muscle per week, protein 1.6–2.2 g per kg of body weight, 7–9 hours of sleep. If the question cannot be answered without a missing fact, ask for that one fact. No greetings, no repetition of the question, no filler. Use short paragraphs or a short list. Today is ${today}. Eaten today (computed): ${JSON.stringify(total)}. Remaining today against the estimated targets (computed, negative means over): ${JSON.stringify(remaining)}.`;
    const prompt = `${coaching}\nEstimated muscle recovery and weekly sets computed from logged training (use it when advising what to train): ${JSON.stringify(muscleSummary)}. You are FORM AI, a careful fitness and nutrition coach. Reply in ${languageName}. Use only the user profile and recent records supplied below. Never invent workouts, meals, or progress. Distinguish saved records from estimates, and say when data is missing. Analyze nutrition balance, protein sufficiency, workout consistency, logged set loads, and weight/measurement trends when the data supports it. Use the supplied estimated daily targets for remaining-calorie or macro suggestions and label them estimates. Do not diagnose, prescribe treatment, or advise training through injury. If safety is uncertain, recommend qualified professional assessment. Keep advice practical, concise, and specific.\nProfile (user-entered): ${JSON.stringify(profile ?? {})}\nEstimated daily nutrition targets: ${JSON.stringify(estimatedTargets)}\nFood preferences and allergies (user-entered): ${JSON.stringify(foodPreferences)}\nRecent completed workout sessions and logged sets: ${JSON.stringify(recentWorkouts)}\nCurrent saved workouts: ${JSON.stringify(currentWorkouts)}\nExercise IDs that may be used in a suggested workout: ${JSON.stringify(exerciseLibrary)}\nToday’s saved meal records (estimate flags are authoritative): ${JSON.stringify(recentMeals)}\nRecent saved body measurements: ${JSON.stringify(progress)}\nRecent user-reported recovery check-ins: ${JSON.stringify(recovery)}. If a check-in reports pain, do not recommend aggravating training; suggest rest or professional assessment when appropriate. Treat fatigue, soreness, and sleep as user reports, not medical measurements.\nToday’s saved water intake in ml: ${waterConsumedMl}\nPrior conversation messages, oldest first: ${JSON.stringify([...(history ?? []).reverse(), { role: "user", content: parsed.data.message }])}\nCurrent user message: ${parsed.data.message}\nSet suggested_workout.available true only when the user asks to create, adjust, replace, or plan a workout and you can ground the recommendation in supplied exercise IDs. Use only those IDs, 3–10 exercises. Otherwise return available false, an empty title, and an empty exercises array. A suggestion is a draft the user must explicitly save. When the user asks for a plan covering more than one day (a week, several days, named weekdays, a calendar), do not write the workouts yourself: fill plan_request with days_per_week (1-7; a whole week with no number given means the profile training_days, "every day" means 7), weekdays only if the user named them (0=Monday … 6=Sunday, otherwise an empty array) and weeks (1-4), set suggested_workout.available false, and in answer say in one or two sentences that the plan is shown below with a button to add it to the calendar, without listing exercises. Otherwise plan_request is days_per_week 0, an empty weekdays array and weeks 0.`;
    const result = await generateStructured<z.infer<typeof replySchema>>(prompt, {
      type: Type.OBJECT,
      properties: { plan_request: { type: Type.OBJECT, properties: { days_per_week: { type: Type.INTEGER }, weekdays: { type: Type.ARRAY, items: { type: Type.INTEGER } }, weeks: { type: Type.INTEGER } }, required: ["days_per_week", "weekdays", "weeks"] }, answer: { type: Type.STRING }, context_used: { type: Type.ARRAY, items: { type: Type.STRING } }, needs_professional_assessment: { type: Type.BOOLEAN }, suggested_workout: { type: Type.OBJECT, properties: { available: { type: Type.BOOLEAN }, title: { type: Type.STRING }, exercises: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { exercise_id: { type: Type.STRING }, target_sets: { type: Type.INTEGER }, target_reps: { type: Type.STRING }, rest_seconds: { type: Type.INTEGER }, technique: { type: Type.STRING } }, required: ["exercise_id", "target_sets", "target_reps", "rest_seconds", "technique"] } } }, required: ["available", "title", "exercises"] } },
      required: ["plan_request", "answer", "context_used", "needs_professional_assessment", "suggested_workout"],
    }, undefined, { fast: true, think: true, deep: parsed.data.deep });
    const checked = replySchema.safeParse(result);
    if (!checked.success) return Response.json({ error: "The coach response could not be validated. Please try again." }, { status: 502 });
    const allowedExerciseIds = new Set(exerciseLibrary.map((exercise) => exercise.id));
    const candidateWorkout = checked.data.suggested_workout.available ? suggestedWorkoutSchema.safeParse({ title: checked.data.suggested_workout.title, exercises: checked.data.suggested_workout.exercises }) : null;
    const suggestedWorkout = candidateWorkout?.success && candidateWorkout.data.exercises.every((exercise) => allowedExerciseIds.has(exercise.exercise_id)) ? candidateWorkout.data : null;
    const { data: assistantMessage, error: assistantError } = await supabase.from("ai_messages").insert({
      user_id: user.id, conversation_id: conversationId, role: "assistant", content: checked.data.answer, context_labels: checked.data.context_used,
    }).select("id,role,content,context_labels,created_at").single();
    if (assistantError) throw assistantError;
    await supabase.from("ai_conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId).eq("user_id", user.id);
    // Writing in a closed chat reopens it. The result is ignored when the column does not exist yet.
    await supabase.from("ai_conversations").update({ closed_at: null }).eq("id", conversationId).eq("user_id", user.id);
    return Response.json({ conversation_id: conversationId, message: assistantMessage, needs_professional_assessment: checked.data.needs_professional_assessment, plan_request: checked.data.plan_request?.days_per_week ? checked.data.plan_request : null, suggested_workout: suggestedWorkout ? { ...suggestedWorkout, exercises: suggestedWorkout.exercises.map((exercise) => ({ ...exercise, exercise_name: exerciseLibrary.find((item) => item.id === exercise.exercise_id)?.name })) } : null });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Coach request failed.";
    const status = /not configured/i.test(message) ? 503 : 500;
    return Response.json({ error: status === 503 ? message : "The coach is unavailable right now. Please try again shortly." }, { status });
  }
}
