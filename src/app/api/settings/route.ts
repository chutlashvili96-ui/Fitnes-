import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to view settings." }, { status: 401 });
    const { data, error } = await supabase.from("user_preferences").select("language,theme,ai_data_consent_at").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    return Response.json({ email: user.email ?? "", preferences: data });
  } catch { return Response.json({ error: "Settings could not be loaded." }, { status: 500 }); }
}

export async function PATCH(request: Request) {
  const parsed = z.union([z.object({ ai_data_consent: z.boolean() }), z.object({ theme: z.enum(["light", "dark", "system"]) })]).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Settings update is invalid." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to update settings." }, { status: 401 });
    const { error } = "ai_data_consent" in parsed.data
      ? await supabase.from("user_preferences").upsert({ user_id: user.id, ai_data_consent_at: parsed.data.ai_data_consent ? new Date().toISOString() : null }, { onConflict: "user_id" })
      : await supabase.from("user_preferences").upsert({ user_id: user.id, theme: parsed.data.theme }, { onConflict: "user_id" });
    if (error) throw error;
    return Response.json(parsed.data);
  } catch { return Response.json({ error: "Settings could not be saved." }, { status: 500 }); }
}
