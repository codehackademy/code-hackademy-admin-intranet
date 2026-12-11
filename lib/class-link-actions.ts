"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/shared/src/ui/action-form";
import { requireProfile } from "./auth";
import { parseStartsAt } from "./class-link-time";
import { parseTarget } from "./class-link-targets";
import { staffErrorMessage } from "./review-errors";
import { getSupabase } from "./supabase";

/** Every action calls a database function that re-checks the role and the cohort-course assignment; this file only validates input. */
const url = z.string().trim().min(1, "Enter the link.").max(2000).regex(/^https:\/\/\S+$/, "The link must start with https:// and contain no spaces.");
const title = z.string().trim().max(160, "Keep the title under 160 characters.");

const bad = (field: string, message: string): FormState => ({ ok: false, message, fieldErrors: { [field]: [message] } });

export async function addClassLink(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireProfile();
  const target = parseTarget(fd.get("target"));
  if (!target) return bad("target", "Choose a project or task.");
  const u = url.safeParse(fd.get("url"));
  if (!u.success) return bad("url", u.error.issues[0]!.message);
  const t = title.safeParse(fd.get("title") ?? "");
  if (!t.success) return bad("title", t.error.issues[0]!.message);
  const when = parseStartsAt(fd.get("startsAt"), me.timezone ?? "UTC");
  if (!when.ok) return bad("startsAt", "Enter a valid date and time.");
  const { error } = await (await getSupabase()).rpc("add_class_link", {
    p_cohort_project: target.cohortProjectId, p_task: target.taskId, p_url: u.data, p_title: t.data, p_starts_at: when.iso,
  });
  if (error) return { ok: false, message: staffErrorMessage(error.message) };
  revalidatePath("/class-links");
  return { ok: true, message: "Class link added. Students of that course can see it on the project page, and in their calendar if you gave it a time." };
}

export async function updateClassLink(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireProfile();
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return { ok: false, message: staffErrorMessage("NOT_FOUND") };
  const u = url.safeParse(fd.get("url"));
  if (!u.success) return bad("url", u.error.issues[0]!.message);
  const t = title.safeParse(fd.get("title") ?? "");
  if (!t.success) return bad("title", t.error.issues[0]!.message);
  const when = parseStartsAt(fd.get("startsAt"), me.timezone ?? "UTC");
  if (!when.ok) return bad("startsAt", "Enter a valid date and time.");
  const { error } = await (await getSupabase()).rpc("update_class_link", { p_id: id.data, p_url: u.data, p_title: t.data, p_starts_at: when.iso });
  if (error) return { ok: false, message: staffErrorMessage(error.message) };
  revalidatePath("/class-links");
  return { ok: true, message: "Saved." };
}

export async function removeClassLink(id: string): Promise<void> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return;
  await requireProfile();
  await (await getSupabase()).rpc("remove_class_link", { p_id: parsed.data });
  revalidatePath("/class-links");
}
