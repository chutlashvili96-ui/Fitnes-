import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const recoverySchema = z.object({
  fatigue: z.coerce.number().int().min(1).max(10),
  soreness: z.coerce.number().int().min(1).max(10),
  sleep_hours: z.coerce.number().min(0).max(24).nullable(),
  pain_reported: z.boolean(),
  logged_on: z.string().date().optional(),
  notes: z.string().trim().max(500).optional().default(""),
});

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to view recovery check-ins." }, { status: 401 });
    const { data, error } = await supabase.from("recovery_logs").select("id,logged_on,fatigue,soreness,sleep_hours,pain_reported,notes").eq("user_id", user.id).order("logged_on", { ascending: false }).limit(30);
    if (error) throw error;
    return Response.json({ entries: data ?? [] });
  } catch {
    return Response.json({ error: "Recovery check-ins could not be loaded. Apply the latest Supabase migration." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const parsed = recoverySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter valid recovery details." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to save a recovery check-in." }, { status: 401 });
    const { data, error } = await supabase.from("recovery_logs").upsert({
      user_id: user.id,
      fatigue: parsed.data.fatigue,
      soreness: parsed.data.soreness,
      sleep_hours: parsed.data.sleep_hours,
      pain_reported: parsed.data.pain_reported,
      notes: parsed.data.notes || null,
      logged_on: parsed.data.logged_on ?? new Date().toISOString().slice(0, 10),
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id,logged_on" }).select("id,logged_on,fatigue,soreness,sleep_hours,pain_reported,notes").single();
    if (error) throw error;
    return Response.json({ entry: data }, { status: 201 });
  } catch {
    return Response.json({ error: "Recovery check-in could not be saved. Apply the latest Supabase migration." }, { status: 503 });
  }
}
