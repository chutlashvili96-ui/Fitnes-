import { Type } from "@google/genai";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generateStructured } from "@/lib/ai/gemini";

const requestSchema = z.object({
  text: z.string().trim().max(3000).optional(),
  image: z.object({ mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]), data: z.string().min(1).max(7_000_000) }).optional(),
}).refine((value) => Boolean(value.text) !== Boolean(value.image), "Provide either a meal description or a photo.");
const responseSchema = z.object({
  meal_name: z.string().min(1).max(120),
  items: z.array(z.object({
    name: z.string().min(1).max(160), quantity_g: z.number().positive().max(10000),
    calories: z.number().min(0).max(20000), protein_g: z.number().min(0).max(1000),
    carbs_g: z.number().min(0).max(2000), fat_g: z.number().min(0).max(1000),
    confidence: z.enum(["low", "medium", "high"]),
  })).min(1).max(20),
  estimate_note: z.string().max(500),
});

export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send a meal description or a supported image." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before analyzing food." }, { status: 401 });
    const { data: preferences, error } = await supabase.from("user_preferences").select("language,ai_data_consent_at").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    if (!preferences?.ai_data_consent_at) return Response.json({ code: "ai_consent_required", error: "AI data consent is required." }, { status: 403 });
    const { data: allowed, error: limitError } = await supabase.rpc("consume_ai_request_limit");
    if (limitError) throw limitError;
    if (!allowed) return Response.json({ error: "AI request limit reached. Try again later." }, { status: 429 });

    const isPhoto = Boolean(parsed.data.image);
    const prompt = `Analyze this meal for a nutrition diary. Respond in language ${preferences.language ?? "en"}. ${isPhoto ? "Identify only visible foods; do not claim to know hidden ingredients, oil, or exact portion size. Estimate portions from visual cues and use low confidence when uncertain." : `Interpret this user-entered meal: ${parsed.data.text}`} Estimate each item calories and macros based on edible portions. These are estimates, never exact or verified label data. Return a concise note stating uncertainty. Keep item names clear and quantity in grams.`;
    const result = await generateStructured<unknown>(prompt, {
      type: Type.OBJECT,
      properties: {
        meal_name: { type: Type.STRING }, estimate_note: { type: Type.STRING },
        items: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: {
          name: { type: Type.STRING }, quantity_g: { type: Type.NUMBER }, calories: { type: Type.NUMBER },
          protein_g: { type: Type.NUMBER }, carbs_g: { type: Type.NUMBER }, fat_g: { type: Type.NUMBER },
          confidence: { type: Type.STRING, enum: ["low", "medium", "high"] },
        }, required: ["name", "quantity_g", "calories", "protein_g", "carbs_g", "fat_g", "confidence"] } },
      }, required: ["meal_name", "estimate_note", "items"],
    }, parsed.data.image, { fast: true });
    const checked = responseSchema.safeParse(result);
    if (!checked.success) return Response.json({ error: "The food analysis could not be validated. Please edit the meal manually." }, { status: 502 });
    return Response.json({ ...checked.data, source: "gemini_estimate" });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    console.error("Food analysis failed:", message.slice(0, 500));
    // The upstream status code (never the raw message) tells quota, key and outage problems apart.
    const upstream = cause && typeof cause === "object" && "status" in cause && typeof cause.status === "number" ? ` (Gemini ${cause.status})` : "";
    return Response.json({ error: /not configured/i.test(message) ? message : `Food analysis is temporarily unavailable.${upstream}` }, { status: /not configured/i.test(message) ? 503 : 502 });
  }
}
