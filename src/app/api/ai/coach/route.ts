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

    const { data: profile, error: profileError } = await supabase.from("profiles").select("display_name,age,sex,height_cm,current_weight_kg,target_weight_kg,goal,experience,training_days,training_location,equipment,injuries,limitations").eq("id", user.id).maybeSingle();
    if (profileError) throw profileError;
    const { data: recentWorkouts } = await supabase.from("workout_sessions").select("started_at,completed_at,workouts(title)").eq("user_id", user.id).order("started_at", { ascending: false }).limit(12);
    const { data: recentMeals } = await supabase.from("meals").select("name,eaten_at,meal_items(food_name,quantity_g,calories,protein_g,carbs_g,fat_g,is_estimate)").eq("user_id", user.id).order("eaten_at", { ascending: false }).limit(20);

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
    const prompt = `You are FORM AI, a careful fitness and nutrition coach. Reply in language code ${language}. Use only the user profile and recent records supplied below. Never invent workouts, meals, or progress. Distinguish saved records from estimates, and say when data is missing. Do not diagnose, prescribe treatment, or advise training through injury. If safety is uncertain, recommend qualified professional assessment. Keep advice practical, concise, and specific.\nProfile (user-entered): ${JSON.stringify(profile ?? {})}\nRecent completed workout sessions (saved records): ${JSON.stringify(recentWorkouts ?? [])}\nRecent meals and nutrition (user-entered; marked estimate when applicable): ${JSON.stringify(recentMeals ?? [])}\nPrior conversation messages, oldest first: ${JSON.stringify([...(history ?? []).reverse(), { role: "user", content: parsed.data.message }])}\nCurrent user message: ${parsed.data.message}`;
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
