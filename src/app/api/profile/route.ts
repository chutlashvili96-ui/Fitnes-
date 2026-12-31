import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const profileSchema = z.object({
  display_name: z.string().trim().min(1).max(80),
  age: z.coerce.number().int().min(13).max(110),
  sex: z.enum(["female", "male", "intersex", "prefer_not_to_say"]),
  height_cm: z.coerce.number().min(80).max(250),
  current_weight_kg: z.coerce.number().min(25).max(400),
  target_weight_kg: z.coerce.number().min(25).max(400),
  goal: z.enum(["fat_loss", "muscle_gain", "recomposition", "weight_maintenance", "general_fitness", "strength"]),
  experience: z.enum(["beginner", "intermediate", "advanced"]),
  activity_level: z.enum(["sedentary", "light", "moderate", "active", "very_active"]),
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

type ProfileForNutrition = {
  age: number | null;
  sex: string | null;
  height_cm: number | null;
  current_weight_kg: number | null;
  training_days: number | null;
  activity_level?: string | null;
  goal: string | null;
};

function calculateNutrition(profile: ProfileForNutrition) {
  const { age, sex, height_cm, current_weight_kg: weight, training_days: days } = profile;
  if (age === null || age < 18) return { bmr: null, tdee: null, calories: null, protein_g: null, carbs_g: null, fat_g: null, reason: "adult_profile_required" as const };
  if (!weight || !height_cm || (sex !== "female" && sex !== "male")) return { bmr: null, tdee: null, calories: null, protein_g: null, carbs_g: null, fat_g: null, reason: "more_profile_details_required" as const };

  // Mifflin–St Jeor estimate; training frequency is only a rough proxy for total activity.
  const bmr = Math.round(10 * weight + 6.25 * height_cm - 5 * age + (sex === "male" ? 5 : -161));
  const activityFactor = profile.activity_level ? ({ sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 }[profile.activity_level] ?? 1.55) : ((days ?? 3) <= 2 ? 1.2 : (days ?? 3) <= 4 ? 1.375 : (days ?? 3) <= 6 ? 1.55 : 1.725);
  const tdee = Math.round(bmr * activityFactor);
  const calorieFactor = profile.goal === "fat_loss" ? 0.85 : profile.goal === "muscle_gain" ? 1.08 : 1;
  const calories = Math.round((tdee * calorieFactor) / 10) * 10;
  const proteinPerKg = profile.goal === "general_fitness" || profile.goal === "strength" ? 1.6 : 1.8;
  const protein_g = Math.round((weight * proteinPerKg) / 5) * 5;
  const fat_g = Math.round((calories * 0.25 / 9) / 5) * 5;
  const carbs_g = Math.max(0, Math.round((calories - protein_g * 4 - fat_g * 9) / 4 / 5) * 5);
  return { bmr, tdee, calories, protein_g, carbs_g, fat_g, water_ml: Math.round(weight * 35 / 250) * 250, reason: null };
}

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to load your profile." }, { status: 401 });
    const { data: profile, error } = await supabase.from("profiles").select("id, display_name, age, sex, height_cm, current_weight_kg, target_weight_kg, goal, experience, activity_level, training_days, training_location, equipment, injuries, limitations, preferred_exercises, disliked_exercises, updated_at").eq("id", user.id).maybeSingle();
    if (error) throw error;
    if (!profile) return Response.json({ code: "profile_missing" }, { status: 404 });
    const { data: latestProgress, error: progressError } = await supabase.from("progress_entries").select("weight_kg").eq("user_id", user.id).not("weight_kg", "is", null).order("measured_at", { ascending: false }).limit(1).maybeSingle();
    if (progressError) throw progressError;
    const activeProfile = latestProgress?.weight_kg ? { ...profile, current_weight_kg: latestProgress.weight_kg } : profile;
    const { data: preferences, error: preferencesError } = await supabase.from("user_preferences").select("language, dietary_preferences, allergies, food_restrictions, disliked_foods, meals_per_day, ai_data_consent_at").eq("user_id", user.id).maybeSingle();
    if (preferencesError) throw preferencesError;
    return Response.json({ profile: activeProfile, preferences, nutrition: calculateNutrition(activeProfile) });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    if (/not configured/i.test(message)) return Response.json({ code: "supabase_not_configured" }, { status: 503 });
    if (/relation .* does not exist|schema cache/i.test(message)) return Response.json({ code: "database_migration_missing" }, { status: 503 });
    return Response.json({ error: "Your profile could not be loaded." }, { status: 500 });
  }
}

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
