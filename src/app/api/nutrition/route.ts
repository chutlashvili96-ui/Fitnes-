import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const mealSchema = z.object({
  name: z.string().trim().min(1).max(120),
  items: z.array(z.object({
    food_name: z.string().trim().min(1).max(160), quantity_g: z.coerce.number().positive().max(10000),
    calories: z.coerce.number().min(0).max(20000), protein_g: z.coerce.number().min(0).max(1000),
    carbs_g: z.coerce.number().min(0).max(2000), fat_g: z.coerce.number().min(0).max(1000),
    is_estimate: z.boolean().default(true), source: z.enum(["gemini_estimate", "usda_fooddata_central", "manual_estimate"]).default("manual_estimate"),
  })).min(1).max(20),
});

export async function GET(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to view your nutrition log." }, { status: 401 });
    const params = new URL(request.url).searchParams;
    const requestedDate = params.get("date");
    const day = requestedDate && z.string().date().safeParse(requestedDate).success ? requestedDate : new Date().toISOString().slice(0, 10);
    const from = params.get("from");
    const to = params.get("to");
    const validFrom = from && z.string().datetime().safeParse(from).success ? from : `${day}T00:00:00.000Z`;
    const validTo = to && z.string().datetime().safeParse(to).success ? to : `${day}T23:59:59.999Z`;
    const { data: meals, error } = await supabase.from("meals")
      .select("id,name,eaten_at,is_favorite,meal_items(id,food_name,quantity_g,calories,protein_g,carbs_g,fat_g,is_estimate,source)")
      .eq("user_id", user.id).gte("eaten_at", validFrom).lt("eaten_at", validTo).order("eaten_at", { ascending: false });
    if (error) throw error;
    const totals = (meals ?? []).reduce((sum, meal) => {
      for (const item of meal.meal_items ?? []) {
        sum.calories += Number(item.calories ?? 0); sum.protein_g += Number(item.protein_g ?? 0);
        sum.carbs_g += Number(item.carbs_g ?? 0); sum.fat_g += Number(item.fat_g ?? 0);
      }
      return sum;
    }, { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
    return Response.json({ meals: meals ?? [], totals, date: day });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    const code = /not configured/i.test(message) ? "supabase_not_configured" : /relation .* does not exist|schema cache/i.test(message) ? "database_migration_missing" : "nutrition_unavailable";
    return Response.json({ code, error: "Nutrition records could not be loaded." }, { status: code === "nutrition_unavailable" ? 500 : 503 });
  }
}

export async function POST(request: Request) {
  const parsed = mealSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Complete each food and nutrition field with a valid value." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before saving a meal." }, { status: 401 });
    const { name, items } = parsed.data;
    const { data: meal, error } = await supabase.from("meals").insert({ user_id: user.id, name, eaten_at: new Date().toISOString() }).select("id,name,eaten_at").single();
    if (error) throw error;
    const { data: savedItems, error: itemError } = await supabase.from("meal_items").insert(items.map((item) => ({
      user_id: user.id, meal_id: meal.id, food_name: item.food_name, quantity_g: item.quantity_g,
      calories: item.calories, protein_g: item.protein_g, carbs_g: item.carbs_g, fat_g: item.fat_g,
      is_estimate: item.is_estimate, source: item.source,
    }))).select("id,food_name,quantity_g,calories,protein_g,carbs_g,fat_g,is_estimate,source");
    if (itemError) { await supabase.from("meals").delete().eq("id", meal.id).eq("user_id", user.id); throw itemError; }
    return Response.json({ meal: { ...meal, meal_items: savedItems ?? [] } }, { status: 201 });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    const code = /not configured/i.test(message) ? "supabase_not_configured" : /relation .* does not exist|schema cache/i.test(message) ? "database_migration_missing" : "meal_save_failed";
    return Response.json({ code, error: "Meal could not be saved." }, { status: code === "meal_save_failed" ? 500 : 503 });
  }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!z.string().uuid().safeParse(id).success) return Response.json({ error: "Meal id is invalid." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before removing a meal." }, { status: 401 });
    const { error } = await supabase.from("meals").delete().eq("id", id).eq("user_id", user.id);
    if (error) throw error;
    return Response.json({ deleted: true });
  } catch { return Response.json({ error: "Meal could not be removed." }, { status: 500 }); }
}
