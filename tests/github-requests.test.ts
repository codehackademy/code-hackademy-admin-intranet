import { beforeEach, describe, expect, it, vi } from "vitest";

const rpcCalls: Array<[string, Record<string, unknown>]> = [];
let rpcResults: Record<string, { data?: unknown; error?: { message: string } | null }> = {};
vi.mock("@/lib/supabase", () => ({
  getSupabase: async () => ({ rpc: (n: string, a: Record<string, unknown>) => { rpcCalls.push([n, a]); return Promise.resolve(rpcResults[n] ?? { data: null, error: null }); } }),
}));
const requireProfile = vi.fn(async () => ({ id: "mod-1", role: "MODERATOR" }));
vi.mock("@/lib/auth", () => ({ requireProfile: () => requireProfile() }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));

import { decideGithubRequest } from "@/lib/github-request-actions";
import { githubProfileUrl, splitRequests, toRequestItems, type RequestRow } from "@/lib/github-requests-model";
import { staffErrorMessage } from "@/lib/review-errors";

const ID = crypto.randomUUID();
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
beforeEach(() => { rpcCalls.length = 0; rpcResults = {}; requireProfile.mockClear(); revalidatePath.mockClear(); });

describe("githubProfileUrl", () => {
  it("links only valid GitHub usernames", () => {
    expect(githubProfileUrl("octocat")).toBe("https://github.com/octocat");
    expect(githubProfileUrl("a-b-c")).toBe("https://github.com/a-b-c");
    for (const bad of ["has space", "../etc", "a/b", "@x", "-x", "x-", "a--b", "", "a".repeat(40), "x?y=1", "x#frag", "javascript:alert(1)"]) expect(githubProfileUrl(bad)).toBeNull();
  });
});

describe("toRequestItems and splitRequests", () => {
  const row = (o: Partial<RequestRow>): RequestRow => ({
    id: "r", new_username: "new-name", old_username: "old-name", reason: null, status: "PENDING", decision_note: null, requested_at: "2026-12-10T08:00:00Z", decided_at: null,
    student: { name: "Ada Obi" }, decider: null, ...o,
  });
  it("flattens the joined row, including the array shape PostgREST can return, and degrades to readable labels", () => {
    const [a] = toRequestItems([row({ student: [{ name: "Ada Obi" }], decider: [{ name: "Mo Dera" }] })]);
    expect(a).toMatchObject({ studentName: "Ada Obi", deciderName: "Mo Dera", profileUrl: "https://github.com/new-name" });
    const [b] = toRequestItems([row({ student: null })]);
    expect(b).toMatchObject({ studentName: "Unknown student", deciderName: null });
  });
  it("never builds a link from an invalid name that somehow reached the data", () => {
    expect(toRequestItems([row({ new_username: "evil/../x" })])[0]!.profileUrl).toBeNull();
  });
  it("puts the oldest open request first and the newest decision first", () => {
    const items = toRequestItems([
      row({ id: "p2", requested_at: "2026-12-10T09:00:00Z" }), row({ id: "p1", requested_at: "2026-12-10T07:00:00Z" }),
      row({ id: "d1", status: "APPROVED", decided_at: "2026-12-09T10:00:00Z" }), row({ id: "d2", status: "REJECTED", decided_at: "2026-12-10T10:00:00Z" }),
      row({ id: "c", status: "CANCELLED" }),
    ]);
    const s = splitRequests(items);
    expect(s.pending.map((i) => i.id)).toEqual(["p1", "p2"]);
    expect(s.decided.map((i) => i.id)).toEqual(["d2", "d1"]);
  });
});

describe("decideGithubRequest", () => {
  it("approves through the database function, with an optional note", async () => {
    expect(await decideGithubRequest(null, form({ id: ID, approve: "true", note: " Checked. " }))).toMatchObject({ ok: true });
    expect(rpcCalls).toEqual([["decide_github_username_change", { p_request: ID, p_approve: true, p_note: "Checked." }]]);
    expect(revalidatePath).toHaveBeenCalledWith("/github-requests");
  });
  it("approves with no note, sending null", async () => {
    await decideGithubRequest(null, form({ id: ID, approve: "true", note: "" }));
    expect(rpcCalls[0]![1]).toMatchObject({ p_approve: true, p_note: null });
  });
  it("declines only with a reason, which the student sees", async () => {
    expect(await decideGithubRequest(null, form({ id: ID, approve: "false", note: "Not your account." }))).toMatchObject({ ok: true });
    expect(rpcCalls[0]![1]).toEqual({ p_request: ID, p_approve: false, p_note: "Not your account." });
    rpcCalls.length = 0;
    const r = await decideGithubRequest(null, form({ id: ID, approve: "false", note: "   " }));
    expect(r).toMatchObject({ ok: false, fieldErrors: { note: ["Tell the student why it was declined."] } });
    expect(rpcCalls).toHaveLength(0);
  });
  it("treats anything other than the exact word true as a decline, never as an approval", async () => {
    for (const v of ["TRUE", "1", "yes", "True", ""]) {
      rpcCalls.length = 0;
      await decideGithubRequest(null, form({ id: ID, approve: v, note: "A reason." }));
      expect(rpcCalls[0]![1]).toMatchObject({ p_approve: false });
    }
  });
  it("rejects a bad id and an over-long note before the database", async () => {
    expect(await decideGithubRequest(null, form({ id: "nope", approve: "true" }))).toEqual({ ok: false, message: staffErrorMessage("NOT_FOUND") });
    expect(await decideGithubRequest(null, form({ id: ID, approve: "true", note: "n".repeat(501) }))).toMatchObject({ ok: false });
    expect(rpcCalls).toHaveLength(0);
  });
  it("explains the database's refusals in plain words", async () => {
    for (const code of ["NOT_FOUND", "CONFLICT", "GITHUB_USERNAME_TAKEN"]) {
      rpcResults = { decide_github_username_change: { data: null, error: { message: code } } };
      expect(await decideGithubRequest(null, form({ id: ID, approve: "true" }))).toEqual({ ok: false, message: staffErrorMessage(code) });
    }
    expect(staffErrorMessage("GITHUB_USERNAME_TAKEN")).toContain("only decline");
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it("needs a signed-in staff member first", async () => {
    requireProfile.mockRejectedValueOnce(new Error("REDIRECT:/login"));
    await expect(decideGithubRequest(null, form({ id: ID, approve: "true" }))).rejects.toThrow("REDIRECT:/login");
    expect(rpcCalls).toHaveLength(0);
  });
});
