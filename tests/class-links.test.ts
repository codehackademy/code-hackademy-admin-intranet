import { beforeEach, describe, expect, it, vi } from "vitest";

const rpcCalls: Array<[string, Record<string, unknown>]> = [];
let rpcResults: Record<string, { data?: unknown; error?: { message: string } | null }> = {};
vi.mock("@/lib/supabase", () => ({
  getSupabase: async () => ({ rpc: (n: string, a: Record<string, unknown>) => { rpcCalls.push([n, a]); return Promise.resolve(rpcResults[n] ?? { data: null, error: null }); } }),
}));
let profile = { id: "mod-1", role: "MODERATOR", timezone: "Africa/Lagos" as string | null };
const requireProfile = vi.fn(async () => profile);
vi.mock("@/lib/auth", () => ({ requireProfile: () => requireProfile() }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));

import { addClassLink, removeClassLink, updateClassLink } from "@/lib/class-link-actions";
import { parseStartsAt } from "@/lib/class-link-time";
import { buildTargetOptions, parseTarget, type TargetRow } from "@/lib/class-link-targets";
import { staffErrorMessage } from "@/lib/review-errors";

const CP = crypto.randomUUID();
const TASK = crypto.randomUUID();
const LINK = crypto.randomUUID();
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const good = (extra: Record<string, string> = {}) => form({ target: `cp:${CP}`, url: "https://meet.example.com/a", title: "Live session", startsAt: "", ...extra });

beforeEach(() => { rpcCalls.length = 0; rpcResults = {}; requireProfile.mockClear(); revalidatePath.mockClear(); profile = { id: "mod-1", role: "MODERATOR", timezone: "Africa/Lagos" }; });

describe("parseTarget", () => {
  it("accepts a whole project or one task of it", () => {
    expect(parseTarget(`cp:${CP}`)).toEqual({ cohortProjectId: CP, taskId: null });
    expect(parseTarget(`task:${CP}:${TASK}`)).toEqual({ cohortProjectId: CP, taskId: TASK });
  });
  it.each([null, undefined, 5, "", "cp:", "cp:nope", `cp:${CP}:extra`, `task:${CP}`, `task:${CP}:nope`, `other:${CP}`, `cp:${CP}'; drop table x;--`])("refuses %j", (bad) => {
    expect(parseTarget(bad)).toBeNull();
  });
});

describe("buildTargetOptions", () => {
  const rows: TargetRow[] = [{
    id: CP, unlock_at: "2026-12-10T05:00:00Z",
    projects: { title: "Arrays", tasks: [{ id: "t2", title: "Sort", sequence_no: 2 }, { id: "t1", title: "Sum", sequence_no: 1 }] },
    cohort_courses: { cohorts: { name: "Cohort A" }, courses: { name: "Backend" } },
  }];
  it("lists the project and each task in order, labelled with course and cohort", () => {
    expect(buildTargetOptions(rows)).toEqual([
      { value: `cp:${CP}`, label: "Backend · Cohort A · Arrays (whole project)" },
      { value: `task:${CP}:t1`, label: "Backend · Cohort A · Arrays › Sum" },
      { value: `task:${CP}:t2`, label: "Backend · Cohort A · Arrays › Sort" },
    ]);
  });
  it("copes with array-shaped joins, missing tasks and missing course info", () => {
    const o = buildTargetOptions([{ id: CP, unlock_at: "x", projects: [{ title: "Loops", tasks: null }], cohort_courses: null }, { id: "y", unlock_at: "x", projects: null, cohort_courses: null }]);
    expect(o).toEqual([{ value: `cp:${CP}`, label: "Loops (whole project)" }]);
  });
});

describe("parseStartsAt", () => {
  it("treats blank as no date", () => {
    expect(parseStartsAt("", "UTC")).toEqual({ ok: true, iso: null });
    expect(parseStartsAt("   ", "UTC")).toEqual({ ok: true, iso: null });
    expect(parseStartsAt(null, "UTC")).toEqual({ ok: true, iso: null });
  });
  it("reads a time in the moderator's zone as a UTC instant", () => {
    expect(parseStartsAt("2026-12-11T15:00", "Africa/Lagos")).toEqual({ ok: true, iso: "2026-12-11T14:00:00.000Z" });
    expect(parseStartsAt("2026-12-11T15:00", "UTC")).toEqual({ ok: true, iso: "2026-12-11T15:00:00.000Z" });
    expect(parseStartsAt("2026-12-11T15:00", "America/New_York")).toEqual({ ok: true, iso: "2026-12-11T20:00:00.000Z" });
  });
  it("refuses text that is not a date and time", () => {
    for (const bad of ["tomorrow", "11/12/2026", "2026-12-11", "2026-12-11T15:00:30", "2026-12-11 15:00"]) expect(parseStartsAt(bad, "UTC")).toEqual({ ok: false });
  });
  it("refuses impossible values instead of silently rolling them over to another date", () => {
    for (const bad of ["2026-13-40T99:99", "2026-02-30T10:00", "2026-12-11T25:00", "2026-12-32T10:00", "2026-00-10T10:00", "2026-12-11T10:60"]) {
      expect(parseStartsAt(bad, "UTC")).toEqual({ ok: false });
      expect(parseStartsAt(bad, "Africa/Lagos")).toEqual({ ok: false });
    }
  });
  it("accepts real edge dates, including 29 February of a leap year", () => {
    expect(parseStartsAt("2028-02-29T10:00", "UTC")).toEqual({ ok: true, iso: "2028-02-29T10:00:00.000Z" });
    expect(parseStartsAt("2026-12-31T23:59", "UTC")).toEqual({ ok: true, iso: "2026-12-31T23:59:00.000Z" });
    expect(parseStartsAt("2027-02-29T10:00", "UTC")).toEqual({ ok: false });
  });
  it("refuses a local time that does not exist because the clocks jump forward", () => {
    expect(parseStartsAt("2026-03-08T02:30", "America/New_York")).toEqual({ ok: false });
    expect(parseStartsAt("2026-03-08T03:30", "America/New_York")).toMatchObject({ ok: true });
  });
  it("refuses an unknown time zone rather than guessing", () => {
    expect(parseStartsAt("2026-12-11T15:00", "Not/AZone")).toEqual({ ok: false });
  });
});

describe("addClassLink", () => {
  it("adds a link as the signed-in staff member, with the time converted from their zone", async () => {
    expect(await addClassLink(null, good({ startsAt: "2026-12-11T15:00" }))).toMatchObject({ ok: true });
    expect(rpcCalls).toEqual([["add_class_link", { p_cohort_project: CP, p_task: null, p_url: "https://meet.example.com/a", p_title: "Live session", p_starts_at: "2026-12-11T14:00:00.000Z" }]]);
    expect(revalidatePath).toHaveBeenCalledWith("/class-links");
  });
  it("attaches it to a task and sends no time when none is given", async () => {
    await addClassLink(null, good({ target: `task:${CP}:${TASK}` }));
    expect(rpcCalls[0]![1]).toMatchObject({ p_task: TASK, p_starts_at: null });
  });
  it.each([
    ["no target", { target: "" }, "target"],
    ["a forged target", { target: `cp:${CP}:x` }, "target"],
    ["plain http", { url: "http://insecure.example.com" }, "url"],
    ["a javascript: link", { url: "javascript:alert(1)" }, "url"],
    ["a data: link", { url: "data:text/html,x" }, "url"],
    ["a link with a space", { url: "https://a b.example.com" }, "url"],
    ["a blank link", { url: "  " }, "url"],
    ["an enormous link", { url: "https://x.example.com/" + "a".repeat(2000) }, "url"],
    ["a title over 160 characters", { title: "t".repeat(161) }, "title"],
    ["an invalid date", { startsAt: "soon" }, "startsAt"],
    ["an impossible date", { startsAt: "2026-02-30T10:00" }, "startsAt"],
  ])("rejects %s before touching the database", async (_l, tamper, field) => {
    const r = await addClassLink(null, good(tamper));
    expect(r).toMatchObject({ ok: false });
    expect(Object.keys(r?.fieldErrors ?? {})).toEqual([field]);
    expect(rpcCalls).toHaveLength(0);
  });
  it("reports a refusal from the database (another cohort) as a plain message", async () => {
    rpcResults = { add_class_link: { data: null, error: { message: "NOT_FOUND" } } };
    expect(await addClassLink(null, good())).toEqual({ ok: false, message: staffErrorMessage("NOT_FOUND") });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it("needs a signed-in staff member first", async () => {
    requireProfile.mockRejectedValueOnce(new Error("REDIRECT:/login"));
    await expect(addClassLink(null, good())).rejects.toThrow("REDIRECT:/login");
    expect(rpcCalls).toHaveLength(0);
  });
  it("falls back to UTC for someone with no time zone set", async () => {
    profile = { ...profile, timezone: null };
    await addClassLink(null, good({ startsAt: "2026-12-11T15:00" }));
    expect(rpcCalls[0]![1]).toMatchObject({ p_starts_at: "2026-12-11T15:00:00.000Z" });
  });
});

describe("updateClassLink", () => {
  it("saves new values", async () => {
    expect(await updateClassLink(null, form({ id: LINK, url: "https://meet.example.com/new", title: "Moved", startsAt: "2026-12-12T10:00" }))).toEqual({ ok: true, message: "Saved." });
    expect(rpcCalls).toEqual([["update_class_link", { p_id: LINK, p_url: "https://meet.example.com/new", p_title: "Moved", p_starts_at: "2026-12-12T09:00:00.000Z" }]]);
  });
  it("can clear the time", async () => {
    await updateClassLink(null, form({ id: LINK, url: "https://meet.example.com/new", title: "", startsAt: "" }));
    expect(rpcCalls[0]![1]).toMatchObject({ p_starts_at: null });
  });
  it("validates like an addition, and a bad id is simply not found", async () => {
    expect(await updateClassLink(null, form({ id: LINK, url: "http://x.example.com", title: "" }))).toMatchObject({ ok: false });
    expect(await updateClassLink(null, form({ id: "nope", url: "https://x.example.com", title: "" }))).toEqual({ ok: false, message: staffErrorMessage("NOT_FOUND") });
    expect(rpcCalls).toHaveLength(0);
  });
  it("shows a refusal from the database", async () => {
    rpcResults = { update_class_link: { data: null, error: { message: "NOT_FOUND" } } };
    expect(await updateClassLink(null, form({ id: LINK, url: "https://x.example.com", title: "" }))).toEqual({ ok: false, message: staffErrorMessage("NOT_FOUND") });
  });
});

describe("removeClassLink", () => {
  it("removes through the database and refreshes the list", async () => {
    await removeClassLink(LINK);
    expect(rpcCalls).toEqual([["remove_class_link", { p_id: LINK }]]);
    expect(revalidatePath).toHaveBeenCalledWith("/class-links");
  });
  it("ignores a malformed id, and needs sign-in", async () => {
    await removeClassLink("nope");
    expect(rpcCalls).toHaveLength(0);
    expect(requireProfile).not.toHaveBeenCalled();
    requireProfile.mockRejectedValueOnce(new Error("REDIRECT:/login"));
    await expect(removeClassLink(LINK)).rejects.toThrow("REDIRECT:/login");
    expect(rpcCalls).toHaveLength(0);
  });
});
