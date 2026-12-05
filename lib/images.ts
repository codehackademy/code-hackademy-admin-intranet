import { getSupabase } from "./supabase";

export type TaskImage = { id: string; url: string; caption: string; filename: string };

/** Reference images for the given tasks with short-lived signed URLs (1 hour), created with the signed-in user's own session. */
export async function taskImages(taskIds: string[]): Promise<Map<string, TaskImage[]>> {
  const out = new Map<string, TaskImage[]>();
  if (!taskIds.length) return out;
  const sb = await getSupabase();
  const { data: rows } = await sb.from("task_reference_images").select("id, task_id, storage_path, filename, caption, sort_order").in("task_id", taskIds).order("sort_order").order("created_at");
  if (!rows?.length) return out;
  const { data: signed } = await sb.storage.from("task-reference-images").createSignedUrls(rows.map((r) => r.storage_path), 3600);
  const urlByPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  for (const r of rows) {
    const url = urlByPath.get(r.storage_path);
    if (!url) continue;
    out.set(r.task_id, [...(out.get(r.task_id) ?? []), { id: r.id, url, caption: r.caption ?? "", filename: r.filename }]);
  }
  return out;
}
