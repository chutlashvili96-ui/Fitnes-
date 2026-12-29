import { z } from "zod";
import { Type } from "@google/genai";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generateStructured } from "@/lib/ai/gemini";

const requestSchema = z.object({
  message: z.string().trim().min(1).max(3000),
  language: z.enum(["en", "ka", "de"]).optional(),
  conversation_id: z.string().uuid().nullable().optional(),
});
const replySchema = z.object({ answer: z.string(), context_used: z.array(z.string()), needs_professional_assessment: z.boolean() });

export async function GET(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to open your coach." }, { status: 401 });
    const { data: preferences, error: preferenceError } = await supabase.from("user_preferences").select("ai_data_consent_at").eq("user_id", user.id).maybeSingle();
    if (preferenceError) throw preferenceError;
    const { data: conversations, error } = await supabase.from("ai_conversations").select("id,title,created_at,updated_at").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(40);
    if (error) throw error;
    const conversationId = new URL(request.url).searchParams.get("conversation_id");
    let messages: unknown[] = [];
    if (conversationId) {
      const ownsConversation = (conversations ?? []).some((conversation) => conversation.id === conversationId);
      if (!ownsConversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
      const { data, error: messageError } = await supabase.from("ai_messages").select("id,role,content,context_labels,created_at").eq("user_id", user.id).eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(200);
      if (messageError) throw messageError;
      messages = data ?? [];
    }
    return Response.json({ conversations: conversations ?? [], messages, consented: Boolean(preferences?.ai_data_consent_at) });
  } catch {
    return Response.json({ error: "Coach conversations could not be loaded." }, { status: 500 });
  }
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
    const today = new Date().toISOString().slice(0, 10);
    const [workoutResult, mealResult, progressResult, waterResult, preferenceResult, recoveryResult] = await Promise.all([
      supabase.from("workout_sessions").select("started_at,completed_at,workouts(title),workout_sets(set_number,reps,weight_kg,completed_at)").eq("user_id", user.id).order("started_at", { ascending: false }).limit(12),
      supabase.from("meals").select("name,eaten_at,meal_items(food_name,quantity_g,calories,protein_g,carbs_g,fat_g,is_estimate)").eq("user_id", user.id).gte("eaten_at", `${today}T00:00:00.000Z`).order("eaten_at", { ascending: false }).limit(20),
      supabase.from("progress_entries").select("measured_at,weight_kg,waist_cm,chest_cm,hips_cm").eq("user_id", user.id).order("measured_at", { ascending: false }).limit(12),
      supabase.from("water_logs").select("amount_ml").eq("user_id", user.id).eq("logged_on", today),
      supabase.from("user_preferences").select("dietary_preferences,allergies,food_restrictions,disliked_foods").eq("user_id", user.id).maybeSingle(),
      supabase.from("recovery_logs").select("logged_on,fatigue,soreness,sleep_hours,pain_reported,notes").eq("user_id", user.id).order("logged_on", { ascending: false }).limit(7),
    ]);
    const recentWorkouts = workoutResult.data ?? [];
    const recentMeals = mealResult.data ?? [];
    const progress = progressResult.data ?? [];
    const waterConsumedMl = (waterResult.data ?? []).reduce((sum, row) => sum + Number(row.amount_ml), 0);
    const foodPreferences = preferenceResult.data ?? null;
    const recovery = recoveryResult.data ?? [];
    const recoverySchemaMissing = recoveryResult.error && /recovery_logs|schema cache/i.test(recoveryResult.error.message);
    if (workoutResult.error || mealResult.error || progressResult.error || waterResult.error || preferenceResult.error || (recoveryResult.error && !recoverySchemaMissing)) throw new Error("Could not load saved user context.");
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
    const prompt = `You are FORM AI, a careful fitness and nutrition coach. Reply in language code ${language}. Use only the user profile and recent records supplied below. Never invent workouts, meals, or progress. Distinguish saved records from estimates, and say when data is missing. Analyze nutrition balance, protein sufficiency, workout consistency, logged set loads, and weight/measurement trends when the data supports it. Use the supplied estimated daily targets for remaining-calorie or macro suggestions and label them estimates. Do not diagnose, prescribe treatment, or advise training through injury. If safety is uncertain, recommend qualified professional assessment. Keep advice practical, concise, and specific.\nProfile (user-entered): ${JSON.stringify(profile ?? {})}\nEstimated daily nutrition targets: ${JSON.stringify(estimatedTargets)}\nFood preferences and allergies (user-entered): ${JSON.stringify(foodPreferences)}\nRecent completed workout sessions and logged sets: ${JSON.stringify(recentWorkouts)}\nToday’s saved meal records (estimate flags are authoritative): ${JSON.stringify(recentMeals)}\nRecent saved body measurements: ${JSON.stringify(progress)}\nRecent user-reported recovery check-ins: ${JSON.stringify(recovery)}. If a check-in reports pain, do not recommend aggravating training; suggest rest or professional assessment when appropriate. Treat fatigue, soreness, and sleep as user reports, not medical measurements.\nToday’s saved water intake in ml: ${waterConsumedMl}\nPrior conversation messages, oldest first: ${JSON.stringify([...(history ?? []).reverse(), { role: "user", content: parsed.data.message }])}\nCurrent user message: ${parsed.data.message}`;
    const result = await generateStructured<z.infer<typeof replySchema>>(prompt, {
      type: Type.OBJECT,
      properties: { answer: { type: Type.STRING }, context_used: { type: Type.ARRAY, items: { type: Type.STRING } }, needs_professional_assessment: { type: Type.BOOLEAN } },
      required: ["answer", "context_used", "needs_professional_assessment"],
    });
    const checked = replySchema.safeParse(result);
    if (!checked.success) return Response.json({ error: "The coach response could not be validated. Please try again." }, { status: 502 });
    const { data: assistantMessage, error: assistantError } = await supabase.from("ai_messages").insert({
      user_id: user.id, conversation_id: conversationId, role: "assistant", content: checked.data.answer, context_labels: checked.data.context_used,
    }).select("id,role,content,context_labels,created_at").single();
    if (assistantError) throw assistantError;
    await supabase.from("ai_conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId).eq("user_id", user.id);
    return Response.json({ conversation_id: conversationId, message: assistantMessage, needs_professional_assessment: checked.data.needs_professional_assessment });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Coach request failed.";
    const status = /not configured/i.test(message) ? 503 : 500;
    return Response.json({ error: status === 503 ? message : "The coach is unavailable right now. Please try again shortly." }, { status });
  }
}
