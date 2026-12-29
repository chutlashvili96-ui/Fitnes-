// FoodData Central search returns nutrient values per 100 g (or 100 ml).
// Scale them to the listed serving; without a usable serving, show 100 g.
export function usdaPortion(servingSize: number | null | undefined, unit: string | null | undefined, per100: { calories: number; protein_g: number; carbs_g: number; fat_g: number }) {
  const usable = typeof servingSize === "number" && servingSize >= 1 && /^(g|grm|ml|mlt)$/i.test(unit?.trim() ?? "");
  const size = usable ? servingSize : 100;
  const scale = (value: number) => Math.round(value * size / 10) / 10;
  return {
    serving_g: Math.round(size * 10) / 10,
    calories: Math.round(per100.calories * size / 100),
    protein_g: scale(per100.protein_g),
    carbs_g: scale(per100.carbs_g),
    fat_g: scale(per100.fat_g),
  };
}
