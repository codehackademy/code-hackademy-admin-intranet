"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/shared/src/ui/action-form";
import { requireProfile } from "./auth";
import { staffErrorMessage } from "./review-errors";
import { getSupabase } from "./supabase";

/**
 * Every action here calls a database function that re-checks the caller's role and cohort-course assignment, so a
 * crafted request for another cohort's submission is answered "not found" no matter what this file does.
 */
const id = z.uuid();
const reason = z.string().trim().min(10, "Give a reason of at least 10 characters.").max(2000);
// A blank field must never become 0: z.coerce.number() turns "" into 0, which would silently zero a student's grade.
const rawScore = z.string().trim().min(1).transform(Number).pipe(z.number().min(0).max(100));
const scoresSchema = z.array(z.object({ criterion_id: z.uuid(), value: z.number().min(0).max(100) })).min(1).max(50);

const fail = (code: string | null | undefined): FormState => ({ ok: false, message: staffErrorMessage(code) });
const back = (submissionId: string, extra = "") => `/reviews/${submissionId}${extra}`;

function parseScores(fd: FormData): z.infer<typeof scoresSchema> | null {
  try {
    return scoresSchema.parse(JSON.parse(String(fd.get("scores") ?? "")));
  } catch {
    return null;
  }
}

/** Take the 15 minute soft lock on a moderator-judged submission. */
export async function claimSubmission(submissionId: string): Promise<void> {
  const sid = id.safeParse(submissionId);
  if (!sid.success) redirect("/reviews");
  await requireProfile();
  const { error } = await (await getSupabase()).rpc("claim_submission", { p_submission: sid.data });
  redirect(back(sid.data, error ? `?error=${encodeURIComponent(error.message)}` : "?claimed=1"));
}

export async function releaseClaim(submissionId: string): Promise<void> {
  const sid = id.safeParse(submissionId);
  if (!sid.success) redirect("/reviews");
  await requireProfile();
  await (await getSupabase()).rpc("release_claim", { p_submission: sid.data });
  redirect("/reviews?done=released");
}

export async function submitModeratorReview(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireProfile();
  const sid = id.safeParse(fd.get("submissionId"));
  const scores = parseScores(fd);
  if (!sid.success || !scores) return fail("VALIDATION_FAILED");
  const { error } = await (await getSupabase()).rpc("submit_moderator_review", { p_submission: sid.data, p_scores: scores, p_comment: String(fd.get("comment") ?? "") });
  if (error) return fail(error.message);
  redirect("/reviews?done=reviewed");
}

export async function submitSpotCheck(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireProfile();
  const sid = id.safeParse(fd.get("submissionId"));
  const scores = parseScores(fd);
  if (!sid.success || !scores) return fail("VALIDATION_FAILED");
  const { error } = await (await getSupabase()).rpc("submit_spot_check", { p_submission: sid.data, p_scores: scores, p_comment: String(fd.get("comment") ?? "") });
  if (error) return fail(error.message);
  redirect("/reviews?done=spotcheck");
}

/** Change the raw score of any graded submission. The phase multiplier still applies, and the student sees the reason. */
export async function overrideGrade(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireProfile();
  const sid = id.safeParse(fd.get("submissionId"));
  const raw = rawScore.safeParse(fd.get("newRaw"));
  const why = reason.safeParse(fd.get("reason"));
  if (!sid.success || !raw.success) return { ok: false, message: "Enter a raw score from 0 to 100.", fieldErrors: { newRaw: ["Enter a score from 0 to 100."] } };
  if (!why.success) return { ok: false, message: why.error.issues[0]!.message, fieldErrors: { reason: [why.error.issues[0]!.message] } };
  const { error } = await (await getSupabase()).rpc("override_grade", { p_submission: sid.data, p_new_raw: raw.data, p_reason: why.data });
  if (error) return fail(error.message);
  revalidatePath(back(sid.data));
  return { ok: true, message: "The grade was changed. The student has been told, with your reason." };
}

/** Discard a submission, for example a biased peer review. It leaves the current-grade calculation and the student may submit again. */
export async function invalidateSubmission(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireProfile();
  const sid = id.safeParse(fd.get("submissionId"));
  const why = reason.safeParse(fd.get("reason"));
  if (!sid.success) return fail("NOT_FOUND");
  if (!why.success) return { ok: false, message: why.error.issues[0]!.message, fieldErrors: { reason: [why.error.issues[0]!.message] } };
  const { error } = await (await getSupabase()).rpc("invalidate_submission", { p_submission: sid.data, p_reason: why.data });
  if (error) return fail(error.message);
  revalidatePath(back(sid.data));
  return { ok: true, message: "The submission was invalidated. The student has been told and can submit again." };
}

/** Suspend or reinstate a student, with a mandatory reason when suspending. */
export async function setStudentSuspension(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireProfile();
  const student = id.safeParse(fd.get("studentId"));
  const back_ = id.safeParse(fd.get("submissionId"));
  const suspend = fd.get("suspend") === "true";
  const why = z.string().trim().min(5, "Give a reason of at least 5 characters.").max(2000).safeParse(fd.get("reason"));
  if (!student.success) return fail("NOT_FOUND");
  if (suspend && !why.success) return { ok: false, message: why.error.issues[0]!.message, fieldErrors: { reason: [why.error.issues[0]!.message] } };
  const { error } = await (await getSupabase()).rpc("set_student_suspension", { p_student: student.data, p_suspended: suspend, p_reason: suspend && why.success ? why.data : null });
  if (error) return fail(error.message);
  if (back_.success) revalidatePath(back(back_.data));
  return { ok: true, message: suspend ? "The student is suspended and has been notified." : "The student is reinstated and has been notified." };
}
