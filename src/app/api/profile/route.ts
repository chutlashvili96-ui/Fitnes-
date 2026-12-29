import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const profileSchema = z.object({
  display_name: z.string().trim().min(1).max(80),
  age: z.coerce.number().int().min(13).max(110),
  sex: z.enum(["female", "male", "intersex", "prefer_not_to_say"]),
  height_cm: z.coerce.number().min(80).max(250),
  current_weight_kg: z.coerce.number().min(25).max(400),
  target_weight_kg: z.coerce.number().min(25).max(400),
  goal: z.enum(["fat_loss", "muscle_gain", "recomposition", "general_fitness", "strength"]),
  experience: z.enum(["beginner", "intermediate", "advanced"]),
  training_days: z.coerce.number().int().min(1).max(7),
  training_location: z.enum(["gym", "home", "both"]),
  equipment: z.array(z.string().max(50)).max(30),
  injuries: z.array(z.string().max(120)).max(20),
  limitations: z.array(z.string().max(120)).max(20),
  language: z.enum(["en", "ka", "de"]),
  dietary_preferences: z.array(z.string().max(50)).max(20),
  allergies: z.array(z.string().max(100)).max(30),
  food_restrictions: z.array(z.string().max(100)).max(30),
  disliked_foods: z.array(z.string().max(100)).max(30),
  meals_per_day: z.coerce.number().int().min(1).max(8),
  ai_data_consent: z.literal(true),
});

export async function POST(request: Request) {
  const parsed = profileSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Check the required fields and try again." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before saving your profile." }, { status: 401 });
    const { ai_data_consent, ...input } = parsed.data;
    const { language, dietary_preferences, allergies, food_restrictions, disliked_foods, meals_per_day, ...profile } = input;
    const { error: profileError } = await supabase.from("profiles").upsert({ id: user.id, ...profile, updated_at: new Date().toISOString() });
    if (profileError) throw profileError;
    const { error: preferencesError } = await supabase.from("user_preferences").upsert({
      user_id: user.id, language, dietary_preferences, allergies, food_restrictions, disliked_foods, meals_per_day,
      ai_data_consent_at: ai_data_consent ? new Date().toISOString() : null, updated_at: new Date().toISOString(),
    });
    if (preferencesError) throw preferencesError;
    return Response.json({ saved: true });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    if (/not configured/i.test(message)) return Response.json({ code: "supabase_not_configured", error: "Supabase is not configured." }, { status: 503 });
    if (/relation .* does not exist|schema cache/i.test(message)) return Response.json({ code: "database_migration_missing", error: "The Supabase database migration has not been applied." }, { status: 503 });
    return Response.json({ error: "Your profile could not be saved. Please try again." }, { status: 500 });
  }
}
