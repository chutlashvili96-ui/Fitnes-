import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("photo"); const label = z.string().trim().max(80).safeParse(form?.get("label") ?? "");
  if (!(file instanceof File) || !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024 || !label.success) {
    return Response.json({ error: "Choose a JPEG, PNG, or WebP image under 10 MB." }, { status: 400 });
  }
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before uploading a progress photo." }, { status: 401 });
    const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
    const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from("progress-photos").upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    const { data, error } = await supabase.from("progress_photos").insert({ user_id: user.id, storage_path: path, label: label.data || null }).select("id,storage_path,taken_at,label,created_at").single();
    if (error) { await supabase.storage.from("progress-photos").remove([path]); throw error; }
    const { data: signed } = await supabase.storage.from("progress-photos").createSignedUrl(path, 3600);
    return Response.json({ photo: { ...data, signed_url: signed?.signedUrl ?? null } }, { status: 201 });
  } catch {
    return Response.json({ error: "Photo could not be saved. Check the Supabase migration and storage setup." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  const id = z.string().uuid().safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return Response.json({ error: "Photo id is invalid." }, { status: 400 });
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: "Sign in before removing a photo." }, { status: 401 });
    const { data: photo, error: lookupError } = await supabase.from("progress_photos").select("storage_path").eq("id", id.data).eq("user_id", user.id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!photo) return Response.json({ error: "Photo not found." }, { status: 404 });
    const { error: removeError } = await supabase.storage.from("progress-photos").remove([photo.storage_path]);
    if (removeError) throw removeError;
    const { error } = await supabase.from("progress_photos").delete().eq("id", id.data).eq("user_id", user.id);
    if (error) throw error;
    return Response.json({ deleted: true });
  } catch { return Response.json({ error: "Photo could not be removed." }, { status: 500 }); }
}
