import { describe, expect, it } from "vitest";
import { availableActions, filterQueue, sortQueue, toQueueItems, type DetailState, type QueueRow } from "@/lib/review-queue";
import { GENERIC_STAFF_ERROR, STAFF_ERROR_MESSAGES, staffErrorMessage } from "@/lib/review-errors";

const NOW = new Date("2026-12-12T10:00:00Z");
const ME = "mod-1";
const row = (o: Partial<QueueRow> = {}): QueueRow => ({
  id: "s1", status: "AWAITING_REVIEW", queued_at: "2026-12-12T08:00:00Z", claimed_by: null, claim_expires_at: null,
  student: { name: "Ada Obi" }, claimer: null,
  tasks: { title: "Essay", judging_mode: "MODERATOR", projects: { title: "Project 1" } },
  cohort_projects: { cohort_courses: { cohorts: { name: "Cohort A" }, courses: { name: "Backend" } } }, ...o,
});

describe("toQueueItems", () => {
  it("flattens the joined row, including the array shape PostgREST can return", () => {
    const [i] = toQueueItems([row({ student: [{ name: "Ada Obi" }], tasks: [{ title: "Essay", judging_mode: "MODERATOR", projects: [{ title: "Project 1" }] }] })], "MODERATOR_TASK", ME, NOW);
    expect(i).toMatchObject({ studentName: "Ada Obi", taskTitle: "Essay", projectTitle: "Project 1", cohortName: "Cohort A", courseName: "Backend", lockedByOther: false, heldByMe: false });
  });
  it("shows a live claim as held by me or by someone else, and an expired one as free", () => {
    const live = "2026-12-12T10:10:00Z";
    const mine = toQueueItems([row({ status: "IN_REVIEW", claimed_by: ME, claim_expires_at: live, claimer: { name: "Me" } })], "MODERATOR_TASK", ME, NOW)[0]!;
    const theirs = toQueueItems([row({ status: "IN_REVIEW", claimed_by: "mod-2", claim_expires_at: live, claimer: { name: "Mo Dera" } })], "MODERATOR_TASK", ME, NOW)[0]!;
    const stale = toQueueItems([row({ status: "IN_REVIEW", claimed_by: "mod-2", claim_expires_at: "2026-12-12T09:00:00Z", claimer: { name: "Mo Dera" } })], "MODERATOR_TASK", ME, NOW)[0]!;
    expect(mine).toMatchObject({ heldByMe: true, lockedByOther: false });
    expect(theirs).toMatchObject({ heldByMe: false, lockedByOther: true, claimedByName: "Mo Dera" });
    expect(stale).toMatchObject({ heldByMe: false, lockedByOther: false, claimedByName: null });
  });
  it("falls back to readable labels when a join is missing", () => {
    const [i] = toQueueItems([row({ student: null, tasks: null, cohort_projects: null })], "SPOT_CHECK", ME, NOW);
    expect(i).toMatchObject({ studentName: "Unknown student", taskTitle: "Task", projectTitle: "Project", cohortName: "", kind: "SPOT_CHECK" });
  });
});

describe("sortQueue and filterQueue", () => {
  const items = toQueueItems(
    [row({ id: "b", queued_at: "2026-12-12T09:00:00Z", student: { name: "Bola" } }), row({ id: "a", queued_at: "2026-12-12T07:00:00Z" }),
     row({ id: "c", status: "IN_REVIEW", claimed_by: "mod-2", claim_expires_at: "2026-12-12T10:10:00Z", queued_at: "2026-12-12T08:00:00Z", student: { name: "Chidi" }, claimer: { name: "Mo" } })],
    "MODERATOR_TASK", ME, NOW,
  );
  it("puts the oldest first (spec 10.1)", () => {
    expect(sortQueue(items).map((i) => i.id)).toEqual(["a", "c", "b"]);
  });
  it("searches student, task, project, cohort and course, ignoring case", () => {
    expect(filterQueue(items, { q: "bola" }).map((i) => i.id)).toEqual(["b"]);
    expect(filterQueue(items, { q: "BACKEND" })).toHaveLength(3);
    expect(filterQueue(items, { q: "nothing like this" })).toHaveLength(0);
  });
  it("filters by waiting or claimed and by type", () => {
    expect(filterQueue(items, { state: "claimed" }).map((i) => i.id)).toEqual(["c"]);
    expect(filterQueue(items, { state: "waiting" }).map((i) => i.id).sort()).toEqual(["a", "b"]);
    expect(filterQueue(items, { kind: "SPOT_CHECK" })).toHaveLength(0);
  });
});

describe("availableActions", () => {
  const base: DetailState = { status: "AWAITING_REVIEW", judgingMode: "MODERATOR", spotCheck: false, judgedByKind: null, claimedBy: null, claimExpiresAt: null, spotCheckedByMe: false };
  const live = "2026-12-12T10:10:00Z";
  const stale = "2026-12-12T09:50:00Z";
  it("lets a moderator claim an unclaimed moderator task, but not review it before claiming", () => {
    expect(availableActions(base, ME, NOW)).toMatchObject({ canClaim: true, canReview: false, canRelease: false, lockedByOther: false, canInvalidate: true, canOverride: false });
  });
  it("lets the claimant review and release it", () => {
    expect(availableActions({ ...base, status: "IN_REVIEW", claimedBy: ME, claimExpiresAt: live }, ME, NOW)).toMatchObject({ canClaim: false, canReview: true, canRelease: true });
  });
  it("shows another moderator's live lock as locked, and takes over an expired one", () => {
    expect(availableActions({ ...base, status: "IN_REVIEW", claimedBy: "mod-2", claimExpiresAt: live }, ME, NOW)).toMatchObject({ lockedByOther: true, canClaim: false, canReview: false });
    expect(availableActions({ ...base, status: "IN_REVIEW", claimedBy: "mod-2", claimExpiresAt: stale }, ME, NOW)).toMatchObject({ lockedByOther: false, canClaim: true });
  });
  it("offers a spot check only for a sampled, peer-reviewed submission this person has not checked", () => {
    const sampled: DetailState = { ...base, judgingMode: "PEER", status: "REVIEWED", judgedByKind: "PEER", spotCheck: true };
    expect(availableActions(sampled, ME, NOW)).toMatchObject({ canSpotCheck: true, canOverride: true, canClaim: false });
    expect(availableActions({ ...sampled, spotCheckedByMe: true }, ME, NOW).canSpotCheck).toBe(false);
    expect(availableActions({ ...sampled, spotCheck: false }, ME, NOW).canSpotCheck).toBe(false);
    expect(availableActions({ ...sampled, judgedByKind: "MODERATOR" }, ME, NOW).canSpotCheck).toBe(false);
  });
  it("allows overrides only on graded work", () => {
    for (const status of ["COMPLETED", "REVIEWED"] as const) expect(availableActions({ ...base, judgingMode: "ARBITER", status }, ME, NOW).canOverride).toBe(true);
    for (const status of ["QUEUED", "TESTING", "AWAITING_REVIEW", "CANCELLED", "FETCH_FAILED"] as const) expect(availableActions({ ...base, judgingMode: "ARBITER", status }, ME, NOW).canOverride).toBe(false);
  });
  it("never offers invalidation while a worker owns the submission, or once it is out of play", () => {
    for (const status of ["FETCHING", "TESTING", "ANALYZING", "CANCELLED", "FETCH_FAILED", "SYSTEM_ERROR"] as const) {
      expect(availableActions({ ...base, judgingMode: "ARBITER", status }, ME, NOW).canInvalidate).toBe(false);
    }
    for (const status of ["COMPLETED", "REVIEWED", "QUEUED", "SUBMITTED", "AWAITING_REVIEW", "IN_REVIEW"] as const) {
      expect(availableActions({ ...base, status }, ME, NOW).canInvalidate).toBe(true);
    }
  });
  it("does not offer claiming on peer or Arbiter tasks", () => {
    expect(availableActions({ ...base, judgingMode: "PEER" }, ME, NOW).canClaim).toBe(false);
    expect(availableActions({ ...base, judgingMode: "ARBITER", status: "QUEUED" }, ME, NOW).canClaim).toBe(false);
  });
});

describe("staffErrorMessage", () => {
  it("explains known codes and keeps unknown ones generic", () => {
    for (const code of Object.keys(STAFF_ERROR_MESSAGES)) expect(staffErrorMessage(code)).toBe(STAFF_ERROR_MESSAGES[code]);
    expect(staffErrorMessage('new row violates row-level security policy for table "reviews"')).toBe(GENERIC_STAFF_ERROR);
    expect(staffErrorMessage(null)).toBe(GENERIC_STAFF_ERROR);
  });
  it("never suggests a cohort exists when it is not found", () => {
    expect(staffErrorMessage("NOT_FOUND")).toContain("isn't in a cohort course you are assigned to");
  });
});
