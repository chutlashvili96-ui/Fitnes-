import { z } from "zod";
import { Type } from "@google/genai";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generateStructured } from "@/lib/ai/gemini";

const requestSchema = z.object({ message: z.string().trim().min(1).max(3000), language: z.enum(["en", "ka", "de"]).default("en") });
const replySchema = z.object({ answer: z.string(), context_used: z.array(z.string()), needs_professional_assessment: z.boolean() });

export async function POST(request: Request) {
  let payload: z.infer<typeof requestSchema>;
  try { payload = requestSchema.parse(await request.json()); }
  catch { return Response.json({ error: "Enter a message of up to 3,000 characters." }, { status: 400 }); }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to use your personal coach." }, { status: 401 });
    const { data: preferences } = await supabase.from("user_preferences").select("language, ai_data_consent_at").eq("user_id", user.id).maybeSingle();
    if (!preferences?.ai_data_consent_at) return Response.json({ error: "Review and accept AI data processing in your preferences before using the personal coach." }, { status: 403 });
    const { data: allowed, error: limitError } = await supabase.rpc("consume_ai_request_limit");
    if (limitError) throw limitError;
    if (!allowed) return Response.json({ error: "You have reached the coach limit for this hour. Please try again later." }, { status: 429 });
    const { data: profile, error } = await supabase.from("profiles").select("display_name, age, sex, height_cm, current_weight_kg, target_weight_kg, goal, experience, injuries, limitations").eq("id", user.id).maybeSingle();
    if (error) throw error;
    const result = await generateStructured<z.infer<typeof replySchema>>(
      `You are FORM AI, a careful fitness and nutrition coach. Respond in ${payload.language}. Use only the supplied profile and message. Never invent user history or records. Treat values as user-provided profile data, not verified medical facts. Do not diagnose, prescribe treatment, or advise training through injury. If safety is uncertain, recommend qualified professional assessment. Keep advice practical and clearly qualify estimates.\nProfile JSON: ${JSON.stringify(profile ?? {})}\nUser message: ${payload.message}`,
      { type: Type.OBJECT, properties: { answer: { type: Type.STRING }, context_used: { type: Type.ARRAY, items: { type: Type.STRING } }, needs_professional_assessment: { type: Type.BOOLEAN } }, required: ["answer", "context_used", "needs_professional_assessment"] },
    );
    const checked = replySchema.safeParse(result);
    if (!checked.success) return Response.json({ error: "The coach response could not be validated. Please try again." }, { status: 502 });
    return Response.json(checked.data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Coach request failed.";
    const status = message.includes("not configured") ? 503 : 500;
    return Response.json({ error: status === 503 ? message : "The coach is unavailable right now. Please try again shortly." }, { status });
  }
}
