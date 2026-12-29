import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const dateSchema = z.string().date();
const createSchema = z.object({ amount_ml: z.coerce.number().int().min(50).max(2000), logged_on: dateSchema.optional() });

export async function GET(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to view water tracking." }, { status: 401 });
    const requestedDate = new URL(request.url).searchParams.get("date");
    const today = new Date().toISOString().slice(0, 10);
    const loggedOn = requestedDate && dateSchema.safeParse(requestedDate).success ? requestedDate : today;
    const { data: entries, error } = await supabase.from("water_logs").select("id,amount_ml,logged_on,created_at").eq("user_id", user.id).eq("logged_on", loggedOn).order("created_at", { ascending: false });
    if (error) throw error;
    return Response.json({ entries: entries ?? [], total_ml: (entries ?? []).reduce((sum, entry) => sum + Number(entry.amount_ml), 0), date: loggedOn });
  } catch {
    return Response.json({ error: "Water records could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Choose a valid water amount." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before saving water." }, { status: 401 });
    const { data, error } = await supabase.from("water_logs").insert({ user_id: user.id, amount_ml: parsed.data.amount_ml, logged_on: parsed.data.logged_on ?? new Date().toISOString().slice(0, 10) }).select("id,amount_ml,logged_on,created_at").single();
    if (error) throw error;
    return Response.json({ entry: data }, { status: 201 });
  } catch {
    return Response.json({ error: "Water entry could not be saved. Apply the latest Supabase migration if this table is missing." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!z.string().uuid().safeParse(id).success) return Response.json({ error: "Water entry id is invalid." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before removing water." }, { status: 401 });
    const { error } = await supabase.from("water_logs").delete().eq("id", id).eq("user_id", user.id);
    if (error) throw error;
    return Response.json({ deleted: true });
  } catch { return Response.json({ error: "Water entry could not be removed." }, { status: 500 }); }
}
