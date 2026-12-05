import type { JudgingMode } from "@/shared/src/constants.ts";
import type { ReviewCriterion } from "@/shared/src/student/review-form";
import { toJudgementModel } from "@/shared/src/student/scores-mappers.ts";
import type { JudgementModel, SubmissionStatus } from "@/shared/src/student/scores.ts";
import type { SubmissionRow } from "@/shared/src/supabase/database.types.ts";
import { sortQueue, toQueueItems, type DetailState, type QueueItem, type QueueRow } from "./review-queue";
import { getSupabase } from "./supabase";

const QUEUE_SELECT =
  "id, status, queued_at, claimed_by, claim_expires_at, student:profiles!submissions_student_id_fkey(name), claimer:profiles!submissions_claimed_by_fkey(name)," +
  " tasks!inner(title, judging_mode, projects(title)), cohort_projects(cohort_courses(cohorts(name), courses(name)))";

/** Everything waiting for this person: moderator-judged tasks, and sampled peer reviews that still need a spot check. Row Level Security limits it to their assigned cohort courses. */
export async function getReviewQueue(meId: string): Promise<QueueItem[]> {
  const sb = await getSupabase();
  const now = new Date();
  const [waiting, sampled] = await Promise.all([
    sb.from("submissions").select(QUEUE_SELECT).in("status", ["AWAITING_REVIEW", "IN_REVIEW"]).eq("tasks.judging_mode", "MODERATOR").order("queued_at", { ascending: true }).limit(300),
    sb.from("submissions").select(QUEUE_SELECT).eq("spot_check", true).eq("status", "REVIEWED").eq("judged_by_kind", "PEER").order("queued_at", { ascending: true }).limit(300),
  ]);
  const sampledRows = (sampled.data ?? []) as unknown as QueueRow[];
  const done = new Set<string>();
  if (sampledRows.length > 0) {
    const { data } = await sb.from("reviews").select("submission_id").eq("is_spot_check", true).in("submission_id", sampledRows.map((r) => r.id));
    for (const r of (data ?? []) as Array<{ submission_id: string }>) done.add(r.submission_id);
  }
  return sortQueue([
    ...toQueueItems((waiting.data ?? []) as unknown as QueueRow[], "MODERATOR_TASK", meId, now),
    ...toQueueItems(sampledRows.filter((r) => !done.has(r.id)), "SPOT_CHECK", meId, now),
  ]);
}

export type ReviewDetail = {
  submission: SubmissionRow;
  state: DetailState;
  task: { id: string; title: string; judgingMode: JudgingMode; descriptionMarkdown: string };
  projectTitle: string;
  cohortName: string;
  courseName: string;
  student: { id: string; name: string; status: "ACTIVE" | "SUSPENDED"; suspensionReason: string | null };
  criteria: ReviewCriterion[];
  judgement: JudgementModel;
  claimedByName: string | null;
};

type One<T> = T | T[] | null | undefined;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/** One submission with everything the review screen needs, or null when it doesn't exist or isn't in the staff member's courses. */
export async function getReviewDetail(submissionId: string, meId: string): Promise<ReviewDetail | null> {
  const sb = await getSupabase();
  const { data: s } = await sb.from("submissions").select("*").eq("id", submissionId).maybeSingle();
  if (!s) return null;
  const submission = s as SubmissionRow;
  const [task, student, cp, criteria, judgement, myCheck, claimer] = await Promise.all([
    sb.from("tasks").select("id, title, judging_mode, description_markdown, projects(title)").eq("id", submission.task_id).maybeSingle(),
    sb.from("profiles").select("id, name, status, suspension_reason").eq("id", submission.student_id).maybeSingle(),
    sb.from("cohort_projects").select("cohort_courses(cohorts(name), courses(name))").eq("id", submission.cohort_project_id).maybeSingle(),
    sb.from("rubric_criteria").select("id, label, description, weight, sort_order").eq("task_id", submission.task_id).order("sort_order"),
    sb.rpc("my_submission_review", { p_submission: submissionId }),
    sb.from("reviews").select("id").eq("submission_id", submissionId).eq("reviewer_id", meId).eq("is_spot_check", true).maybeSingle(),
    submission.claimed_by ? sb.from("profiles").select("name").eq("id", submission.claimed_by).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!task.data || !student.data) return null;
  const t = task.data as unknown as { id: string; title: string; judging_mode: JudgingMode; description_markdown: string; projects: One<{ title: string }> };
  const cc = one((cp.data as unknown as { cohort_courses: One<{ cohorts: One<{ name: string }>; courses: One<{ name: string }> }> } | null)?.cohort_courses);
  const st = student.data as { id: string; name: string; status: "ACTIVE" | "SUSPENDED"; suspension_reason: string | null };
  return {
    submission,
    state: {
      status: submission.status as SubmissionStatus,
      judgingMode: t.judging_mode,
      spotCheck: submission.spot_check,
      judgedByKind: submission.judged_by_kind,
      claimedBy: submission.claimed_by,
      claimExpiresAt: submission.claim_expires_at,
      spotCheckedByMe: Boolean(myCheck.data),
    },
    task: { id: t.id, title: t.title, judgingMode: t.judging_mode, descriptionMarkdown: t.description_markdown ?? "" },
    projectTitle: one(t.projects)?.title ?? "Project",
    cohortName: one(cc?.cohorts)?.name ?? "",
    courseName: one(cc?.courses)?.name ?? "",
    student: { id: st.id, name: st.name, status: st.status, suspensionReason: st.suspension_reason },
    criteria: ((criteria.data ?? []) as Array<{ id: string; label: string; description: string; weight: number | string }>).map((c) => ({
      id: c.id, label: c.label, description: c.description ?? "", weight: Number(c.weight),
    })),
    judgement: toJudgementModel((judgement.data ?? null) as Parameters<typeof toJudgementModel>[0]),
    claimedByName: (claimer.data as { name: string } | null)?.name ?? null,
  };
}
