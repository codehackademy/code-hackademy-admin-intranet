"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/shared/src/ui/action-form";
import { requireProfile } from "./auth";
import { staffErrorMessage } from "./review-errors";
import { getSupabase } from "./supabase";

const note = z.string().trim().max(500, "Keep the note under 500 characters.");

/**
 * Approve or decline a student's GitHub username change. The database function re-checks that the caller is an admin or a
 * moderator of this student's course, that the request is still open, and that the name is still free.
 */
export async function decideGithubRequest(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireProfile();
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return { ok: false, message: staffErrorMessage("NOT_FOUND") };
  const approve = fd.get("approve") === "true";                       // anything but the exact word true is a decline, never an approval
  const n = note.safeParse(fd.get("note") ?? "");
  if (!n.success) return { ok: false, message: n.error.issues[0]!.message, fieldErrors: { note: [n.error.issues[0]!.message] } };
  if (!approve && n.data === "") return { ok: false, message: "Tell the student why it was declined.", fieldErrors: { note: ["Tell the student why it was declined."] } };
  const { error } = await (await getSupabase()).rpc("decide_github_username_change", { p_request: id.data, p_approve: approve, p_note: n.data === "" ? null : n.data });
  if (error) return { ok: false, message: staffErrorMessage(error.message) };
  revalidatePath("/github-requests");
  return { ok: true, message: approve ? "Approved. The username has changed and the student has been told." : "Declined. The student has been told why." };
}
