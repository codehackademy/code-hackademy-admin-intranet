import { splitRequests, toRequestItems, type GithubRequestItem, type RequestRow } from "./github-requests-model";
import { getSupabase } from "./supabase";

const SELECT =
  "id, new_username, old_username, reason, status, decision_note, requested_at, decided_at, " +
  "student:profiles!github_username_requests_student_id_fkey(name), decider:profiles!github_username_requests_decided_by_fkey(name)";

/** Requests from the signed-in moderator's students (an admin sees all). Row Level Security does the scoping. */
export async function getGithubRequestLists(): Promise<{ pending: GithubRequestItem[]; decided: GithubRequestItem[] }> {
  const sb = await getSupabase();
  const [open, done] = await Promise.all([
    sb.from("github_username_requests").select(SELECT).eq("status", "PENDING").order("requested_at", { ascending: true }).limit(200),
    sb.from("github_username_requests").select(SELECT).in("status", ["APPROVED", "REJECTED"]).order("decided_at", { ascending: false }).limit(20),
  ]);
  return splitRequests(toRequestItems([...((open.data ?? []) as unknown as RequestRow[]), ...((done.data ?? []) as unknown as RequestRow[])]));
}
