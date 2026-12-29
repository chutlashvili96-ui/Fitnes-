import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in to view the exercise library." }, { status: 401 });
    const { data, error } = await supabase.from("exercises").select("id,name,description,muscle_groups,equipment,difficulty,is_custom").or(`user_id.is.null,user_id.eq.${user.id}`).order("name").limit(300);
    if (error) throw error;
    return Response.json({ exercises: data ?? [] });
  } catch { return Response.json({ error: "Exercise library could not be loaded." }, { status: 500 }); }
}
