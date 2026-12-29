import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const entrySchema = z.object({
  measured_at: z.string().date(),
  weight_kg: z.coerce.number().min(25).max(400).nullable(),
  chest_cm: z.coerce.number().min(20).max(250).nullable(),
  waist_cm: z.coerce.number().min(20).max(250).nullable(),
  hips_cm: z.coerce.number().min(20).max(250).nullable(),
  arms_cm: z.coerce.number().min(10).max(120).nullable(),
  thighs_cm: z.coerce.number().min(20).max(160).nullable(),
  notes: z.string().trim().max(1000).optional().default(""),
}).refine((entry) => Object.entries(entry).some(([key, value]) => key !== "measured_at" && key !== "notes" && value !== null), "Add at least one measurement.");

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to view your progress." }, { status: 401 });
    const { data, error } = await supabase.from("progress_entries").select("id,measured_at,weight_kg,chest_cm,waist_cm,hips_cm,arms_cm,thighs_cm,notes,created_at").eq("user_id", user.id).order("measured_at", { ascending: true }).limit(500);
    if (error) throw error;
    const { data: photos, error: photoError } = await supabase.from("progress_photos").select("id,storage_path,taken_at,label,created_at").eq("user_id", user.id).order("taken_at", { ascending: true }).limit(100);
    if (photoError) throw photoError;
    const withUrls = await Promise.all((photos ?? []).map(async (photo) => {
      const { data: signed } = await supabase.storage.from("progress-photos").createSignedUrl(photo.storage_path, 3600);
      return { ...photo, signed_url: signed?.signedUrl ?? null };
    }));
    return Response.json({ entries: data ?? [], photos: withUrls });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    const code = /not configured/i.test(message) ? "supabase_not_configured" : /relation .* does not exist|schema cache/i.test(message) ? "database_migration_missing" : "progress_unavailable";
    return Response.json({ code, error: "Progress could not be loaded." }, { status: code === "progress_unavailable" ? 500 : 503 });
  }
}

export async function POST(request: Request) {
  const parsed = entrySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Add a valid measurement before saving." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before saving progress." }, { status: 401 });
    const { data, error } = await supabase.from("progress_entries").insert({ user_id: user.id, ...parsed.data, notes: parsed.data.notes || null }).select("id,measured_at,weight_kg,chest_cm,waist_cm,hips_cm,arms_cm,thighs_cm,notes,created_at").single();
    if (error) throw error;
    return Response.json({ entry: data }, { status: 201 });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    const code = /not configured/i.test(message) ? "supabase_not_configured" : /relation .* does not exist|schema cache/i.test(message) ? "database_migration_missing" : "progress_save_failed";
    return Response.json({ code, error: "Progress entry could not be saved." }, { status: code === "progress_save_failed" ? 500 : 503 });
  }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!z.string().uuid().safeParse(id).success) return Response.json({ error: "Entry id is invalid." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before removing a progress entry." }, { status: 401 });
    const { error } = await supabase.from("progress_entries").delete().eq("id", id).eq("user_id", user.id);
    if (error) throw error;
    return Response.json({ deleted: true });
  } catch { return Response.json({ error: "Progress entry could not be removed." }, { status: 500 }); }
}
