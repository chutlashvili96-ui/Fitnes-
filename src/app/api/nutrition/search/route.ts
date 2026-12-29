import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { usdaPortion } from "@/lib/usda";

type Nutrient = { nutrientNumber?: string; nutrientName?: string; value?: number; unitName?: string };
type FdcFood = { fdcId: number; description: string; dataType?: string; brandOwner?: string; servingSize?: number; servingSizeUnit?: string; foodNutrients?: Nutrient[] };

export async function GET(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to search foods." }, { status: 401 });
  } catch {
    return Response.json({ error: "FoodData Central search is temporarily unavailable." }, { status: 503 });
  }
  const query = z.string().trim().min(2).max(100).safeParse(new URL(request.url).searchParams.get("q"));
  if (!query.success) return Response.json({ error: "Enter at least two characters." }, { status: 400 });
  const apiKey = process.env.USDA_FDC_API_KEY;
  if (!apiKey) return Response.json({ code: "food_search_not_configured", error: "Set USDA_FDC_API_KEY on the server to enable verified food search." }, { status: 503 });
  try {
    const response = await fetch(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(apiKey)}`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: query.data, pageSize: 10, dataType: ["Foundation", "SR Legacy", "Branded", "Survey (FNDDS)"] }),
      signal: AbortSignal.timeout(10000), next: { revalidate: 3600 },
    });
    if (!response.ok) throw new Error(`FoodData Central returned ${response.status}`);
    const data = await response.json() as { foods?: FdcFood[] };
    const foods = (data.foods ?? []).map((food) => {
      const nutrients = food.foodNutrients ?? [];
      const find = (number: string, names: string[]) => nutrients.find((item) => item.nutrientNumber === number || names.some((name) => item.nutrientName?.toLowerCase().includes(name)))?.value ?? 0;
      return {
        fdc_id: food.fdcId, name: food.description, data_type: food.dataType ?? "FoodData Central",
        brand: food.brandOwner ?? null, serving_unit: food.servingSizeUnit ?? null,
        ...usdaPortion(food.servingSize, food.servingSizeUnit, {
          calories: find("208", ["energy"]), protein_g: find("203", ["protein"]), fat_g: find("204", ["total lipid", "fat"]), carbs_g: find("205", ["carbohydrate"]),
        }),
        source: "USDA FoodData Central",
      };
    });
    return Response.json({ foods });
  } catch {
    return Response.json({ error: "FoodData Central search is temporarily unavailable." }, { status: 502 });
  }
}
