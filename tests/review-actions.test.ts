import { beforeEach, describe, expect, it, vi } from "vitest";

const rpcCalls: Array<[string, Record<string, unknown>]> = [];
let rpcResults: Record<string, { data?: unknown; error?: { message: string } | null }> = {};
vi.mock("@/lib/supabase", () => ({
  getSupabase: async () => ({ rpc: (n: string, a: Record<string, unknown>) => { rpcCalls.push([n, a]); return Promise.resolve(rpcResults[n] ?? { data: null, error: null }); } }),
}));
const requireProfile = vi.fn(async () => ({ id: "mod-1", role: "MODERATOR" }));
vi.mock("@/lib/auth", () => ({ requireProfile: () => requireProfile() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`REDIRECT:${url}`); } }));

import {
  claimSubmission, invalidateSubmission, overrideGrade, releaseClaim, setStudentSuspension, submitModeratorReview, submitSpotCheck,
} from "@/lib/review-actions";
import { staffErrorMessage } from "@/lib/review-errors";

const SUB = crypto.randomUUID();
const STU = crypto.randomUUID();
const C1 = crypto.randomUUID();
const C2 = crypto.randomUUID();
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const scores = JSON.stringify([{ criterion_id: C1, value: 80 }, { criterion_id: C2, value: 60 }]);

beforeEach(() => { rpcCalls.length = 0; rpcResults = {}; requireProfile.mockClear(); });

describe("claim and release", () => {
  it("claims through the database and returns to the item", async () => {
    await expect(claimSubmission(SUB)).rejects.toThrow(`REDIRECT:/reviews/${SUB}?claimed=1`);
    expect(rpcCalls).toEqual([["claim_submission", { p_submission: SUB }]]);
  });
  it("passes a refusal back as an error code for the page to explain", async () => {
    rpcResults = { claim_submission: { data: null, error: { message: "CONFLICT" } } };
    await expect(claimSubmission(SUB)).rejects.toThrow(`REDIRECT:/reviews/${SUB}?error=CONFLICT`);
  });
  it("sends a malformed id to the queue without calling the database", async () => {
    await expect(claimSubmission("nope")).rejects.toThrow("REDIRECT:/reviews");
    await expect(releaseClaim("nope")).rejects.toThrow("REDIRECT:/reviews");
    expect(rpcCalls).toHaveLength(0);
  });
  it("releases and confirms", async () => {
    await expect(releaseClaim(SUB)).rejects.toThrow("REDIRECT:/reviews?done=released");
    expect(rpcCalls).toEqual([["release_claim", { p_submission: SUB }]]);
  });
});

describe("submitModeratorReview and submitSpotCheck", () => {
  it("sends the rubric scores and comment to the database and returns to the queue", async () => {
    await expect(submitModeratorReview(null, form({ submissionId: SUB, scores, comment: "Solid." }))).rejects.toThrow("REDIRECT:/reviews?done=reviewed");
    expect(rpcCalls).toEqual([["submit_moderator_review", { p_submission: SUB, p_scores: JSON.parse(scores), p_comment: "Solid." }]]);
  });
  it("records a spot check", async () => {
    await expect(submitSpotCheck(null, form({ submissionId: SUB, scores, comment: "" }))).rejects.toThrow("REDIRECT:/reviews?done=spotcheck");
    expect(rpcCalls[0]![0]).toBe("submit_spot_check");
  });
  it.each([
    ["a bad submission id", { submissionId: "x", scores }],
    ["scores that are not JSON", { submissionId: SUB, scores: "{oops" }],
    ["a value above 100", { submissionId: SUB, scores: JSON.stringify([{ criterion_id: C1, value: 101 }]) }],
    ["no scores", { submissionId: SUB, scores: "[]" }],
  ])("rejects %s before touching the database", async (_l, fields) => {
    expect(await submitModeratorReview(null, form(fields))).toMatchObject({ ok: false });
    expect(await submitSpotCheck(null, form(fields))).toMatchObject({ ok: false });
    expect(rpcCalls).toHaveLength(0);
  });
  it("shows a conflict (someone else holds the lock) as a plain message", async () => {
    rpcResults = { submit_moderator_review: { data: null, error: { message: "CONFLICT" } } };
    expect(await submitModeratorReview(null, form({ submissionId: SUB, scores }))).toEqual({ ok: false, message: staffErrorMessage("CONFLICT") });
  });
});

describe("overrideGrade", () => {
  it("overrides with a reason and confirms", async () => {
    expect(await overrideGrade(null, form({ submissionId: SUB, newRaw: "50", reason: "Rubric applied again after review." }))).toMatchObject({ ok: true });
    expect(rpcCalls).toEqual([["override_grade", { p_submission: SUB, p_new_raw: 50, p_reason: "Rubric applied again after review." }]]);
  });
  it.each([["a short reason", { newRaw: "50", reason: "short" }], ["a score above 100", { newRaw: "101", reason: "A long enough reason." }], ["a negative score", { newRaw: "-1", reason: "A long enough reason." }], ["a blank score", { newRaw: "", reason: "A long enough reason." }], ["a score of only spaces", { newRaw: "   ", reason: "A long enough reason." }], ["a non-numeric score", { newRaw: "abc", reason: "A long enough reason." }]])(
    "rejects %s with a message on the field",
    async (_l, f) => {
      const r = await overrideGrade(null, form({ submissionId: SUB, ...f }));
      expect(r).toMatchObject({ ok: false });
      expect(Object.keys(r?.fieldErrors ?? {}).length).toBeGreaterThan(0);
      expect(rpcCalls).toHaveLength(0);
    },
  );
  it("reports the database's refusal, e.g. an ungraded submission", async () => {
    rpcResults = { override_grade: { data: null, error: { message: "CONFLICT" } } };
    expect(await overrideGrade(null, form({ submissionId: SUB, newRaw: "50", reason: "A long enough reason." }))).toEqual({ ok: false, message: staffErrorMessage("CONFLICT") });
  });
});

describe("invalidateSubmission", () => {
  it("invalidates with a reason", async () => {
    expect(await invalidateSubmission(null, form({ submissionId: SUB, reason: "Copied from another student." }))).toMatchObject({ ok: true });
    expect(rpcCalls).toEqual([["invalidate_submission", { p_submission: SUB, p_reason: "Copied from another student." }]]);
  });
  it("needs a reason and a valid id", async () => {
    expect(await invalidateSubmission(null, form({ submissionId: SUB, reason: "no" }))).toMatchObject({ ok: false });
    expect(await invalidateSubmission(null, form({ submissionId: "x", reason: "A long enough reason." }))).toMatchObject({ ok: false });
    expect(rpcCalls).toHaveLength(0);
  });
});

describe("setStudentSuspension", () => {
  it("suspends with a reason", async () => {
    expect(await setStudentSuspension(null, form({ studentId: STU, submissionId: SUB, suspend: "true", reason: "Repeated plagiarism." }))).toMatchObject({ ok: true });
    expect(rpcCalls).toEqual([["set_student_suspension", { p_student: STU, p_suspended: true, p_reason: "Repeated plagiarism." }]]);
  });
  it("refuses to suspend without a reason", async () => {
    expect(await setStudentSuspension(null, form({ studentId: STU, suspend: "true", reason: " " }))).toMatchObject({ ok: false });
    expect(rpcCalls).toHaveLength(0);
  });
  it("reinstates without needing a reason, sending none", async () => {
    expect(await setStudentSuspension(null, form({ studentId: STU, suspend: "false" }))).toMatchObject({ ok: true });
    expect(rpcCalls).toEqual([["set_student_suspension", { p_student: STU, p_suspended: false, p_reason: null }]]);
  });
  it("treats anything but the exact word true as reinstating, never as suspending", async () => {
    await setStudentSuspension(null, form({ studentId: STU, suspend: "TRUE", reason: "Whatever reason." }));
    expect(rpcCalls[0]![1]).toMatchObject({ p_suspended: false });
  });
  it("answers 'not found' for a student outside the moderator's courses, as the database does", async () => {
    rpcResults = { set_student_suspension: { data: null, error: { message: "NOT_FOUND" } } };
    expect(await setStudentSuspension(null, form({ studentId: STU, suspend: "true", reason: "Not my cohort." }))).toEqual({ ok: false, message: staffErrorMessage("NOT_FOUND") });
  });
});

describe("every action needs a signed-in staff member first", () => {
  it("stops before the database when the session guard redirects", async () => {
    requireProfile.mockRejectedValue(new Error("REDIRECT:/login"));
    await expect(overrideGrade(null, form({ submissionId: SUB, newRaw: "50", reason: "A long enough reason." }))).rejects.toThrow("REDIRECT:/login");
    await expect(invalidateSubmission(null, form({ submissionId: SUB, reason: "A long enough reason." }))).rejects.toThrow("REDIRECT:/login");
    await expect(setStudentSuspension(null, form({ studentId: STU, suspend: "false" }))).rejects.toThrow("REDIRECT:/login");
    await expect(submitModeratorReview(null, form({ submissionId: SUB, scores }))).rejects.toThrow("REDIRECT:/login");
    await expect(claimSubmission(SUB)).rejects.toThrow("REDIRECT:/login");
    expect(rpcCalls).toHaveLength(0);
    requireProfile.mockImplementation(async () => ({ id: "mod-1", role: "MODERATOR" }));
  });
});
