import type { JudgingMode } from "@/shared/src/constants.ts";
import type { SubmissionStatus } from "@/shared/src/student/scores.ts";

/** Pure logic for the review queue and for which actions a staff member may take on a submission. The database enforces all of it again. */

type One<T> = T | T[] | null | undefined;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export type QueueRow = {
  id: string;
  status: SubmissionStatus;
  queued_at: string;
  claimed_by: string | null;
  claim_expires_at: string | null;
  student: One<{ name: string | null }>;
  claimer: One<{ name: string | null }>;
  tasks: One<{ title: string; judging_mode: JudgingMode; projects: One<{ title: string }> }>;
  cohort_projects: One<{ cohort_courses: One<{ cohorts: One<{ name: string }>; courses: One<{ name: string }> }> }>;
};

export type QueueItem = {
  id: string;
  kind: "MODERATOR_TASK" | "SPOT_CHECK";
  studentName: string;
  taskTitle: string;
  projectTitle: string;
  cohortName: string;
  courseName: string;
  status: SubmissionStatus;
  queuedAt: string;
  claimedByName: string | null;
  /** Held by someone else right now (the 15 minute soft lock has not expired). */
  lockedByOther: boolean;
  heldByMe: boolean;
};

const lockActive = (expires: string | null, now: Date) => expires !== null && Date.parse(expires) > now.getTime();

export function toQueueItems(rows: ReadonlyArray<QueueRow>, kind: QueueItem["kind"], meId: string, now: Date): QueueItem[] {
  return rows.map((r) => {
    const task = one(r.tasks);
    const cc = one(one(r.cohort_projects)?.cohort_courses);
    const active = r.status === "IN_REVIEW" && lockActive(r.claim_expires_at, now);
    return {
      id: r.id,
      kind,
      studentName: one(r.student)?.name ?? "Unknown student",
      taskTitle: task?.title ?? "Task",
      projectTitle: one(task?.projects)?.title ?? "Project",
      cohortName: one(cc?.cohorts)?.name ?? "",
      courseName: one(cc?.courses)?.name ?? "",
      status: r.status,
      queuedAt: r.queued_at,
      claimedByName: active ? (one(r.claimer)?.name ?? "A moderator") : null,
      lockedByOther: active && r.claimed_by !== meId,
      heldByMe: active && r.claimed_by === meId,
    };
  });
}

/** Oldest first (spec 10.1), with spot checks after the moderator tasks they sit beside. */
export function sortQueue(items: ReadonlyArray<QueueItem>): QueueItem[] {
  return [...items].sort((a, b) => Date.parse(a.queuedAt) - Date.parse(b.queuedAt));
}

export type QueueFilter = { q?: string; kind?: QueueItem["kind"] | ""; state?: "waiting" | "claimed" | "" };
export function filterQueue(items: ReadonlyArray<QueueItem>, f: QueueFilter): QueueItem[] {
  const q = f.q?.trim().toLowerCase();
  return items.filter((i) => {
    if (f.kind && i.kind !== f.kind) return false;
    if (f.state === "claimed" && !(i.lockedByOther || i.heldByMe)) return false;
    if (f.state === "waiting" && (i.lockedByOther || i.heldByMe)) return false;
    if (q && ![i.studentName, i.taskTitle, i.projectTitle, i.cohortName, i.courseName].some((s) => s.toLowerCase().includes(q))) return false;
    return true;
  });
}

export type DetailState = {
  status: SubmissionStatus;
  judgingMode: JudgingMode;
  spotCheck: boolean;
  judgedByKind: "ARBITER" | "PEER" | "MODERATOR" | null;
  claimedBy: string | null;
  claimExpiresAt: string | null;
  /** The signed-in moderator has already spot checked it. */
  spotCheckedByMe: boolean;
};

export type StaffActions = {
  canClaim: boolean;
  canRelease: boolean;
  canReview: boolean;
  lockedByOther: boolean;
  canSpotCheck: boolean;
  canOverride: boolean;
  canInvalidate: boolean;
};

/** Which buttons to show. These mirror the database rules, which remain the real gate. */
export function availableActions(s: DetailState, meId: string, now: Date): StaffActions {
  const waitingForMod = s.judgingMode === "MODERATOR" && (s.status === "AWAITING_REVIEW" || s.status === "IN_REVIEW");
  const active = s.status === "IN_REVIEW" && lockActive(s.claimExpiresAt, now);
  const mine = active && s.claimedBy === meId;
  return {
    canClaim: waitingForMod && !active,
    canRelease: mine,
    canReview: waitingForMod && mine,
    lockedByOther: waitingForMod && active && !mine,
    canSpotCheck: s.status === "REVIEWED" && s.judgedByKind === "PEER" && s.spotCheck && !s.spotCheckedByMe,
    canOverride: s.status === "COMPLETED" || s.status === "REVIEWED",
    // A worker owns FETCHING, TESTING and ANALYZING until it finishes (the database refuses those too).
    canInvalidate: ["COMPLETED", "REVIEWED", "QUEUED", "SUBMITTED", "AWAITING_REVIEW", "IN_REVIEW"].includes(s.status),
  };
}
