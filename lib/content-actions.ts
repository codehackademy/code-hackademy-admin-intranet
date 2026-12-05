"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PostgrestError } from "@supabase/supabase-js";
import {
  cloneCohortSchema, courseSchema, courseSettingsSchema, eventSchema, holidaySchema, imageCaptionSchema, projectContentSchema, projectDatesSchema,
  projectSchema, referenceSolutionSchema, rubricCriterionSchema, taskSchema, testCaseSchema,
} from "@/shared/src/schemas/index.ts";
import { checkReferenceImage } from "@/shared/src/images.ts";
import { REFERENCE_IMAGES } from "@/shared/src/constants.ts";
import { zonedLocalToUtc } from "@/shared/src/time.ts";
import type { FormState } from "@/shared/src/ui/action-form";
import { requireAdmin } from "./guards";
import { adminTz } from "./tz";
import { getSupabase } from "./supabase";

const errs = (e: { flatten(): { fieldErrors: unknown } }) => e.flatten().fieldErrors as Record<string, string[]>;
const invalid = (e: { flatten(): { fieldErrors: unknown } }): FormState => ({ message: "Check the highlighted fields.", fieldErrors: errs(e) });
const clean = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([k]) => !k.startsWith("$ACTION")));
const refresh = () => revalidatePath("/", "layout");

/** Translate a database error into a message an administrator can act on. */
function dbFail(error: PostgrestError, unique?: FormState): FormState {
  if (error.code === "42501") return { message: "You don't have permission to do that." };
  if (error.code === "23505") return unique ?? { message: "That already exists." };
  if (error.code === "PB001") return { message: `Can't publish yet:\n${error.details ?? ""}` };
  if (error.code === "23514") return { message: error.message.replace(/^.*?:\s*/, "") || "That isn't allowed." };
  return { message: "That couldn't be saved. Nothing was changed. Please try again." };
}

// ---------------------------------------------------------------- courses
export async function updateCourse(courseId: string, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = courseSchema.omit({ slug: true }).safeParse(clean(fd));
  if (!parsed.success) return invalid(parsed.error);
  const { name, description, runtimeStack } = parsed.data;
  const { error } = await (await getSupabase()).from("courses").update({ name, description, runtime_stack: runtimeStack }).eq("id", courseId);
  if (error) return dbFail(error);
  refresh();
  return { ok: true, message: "Course saved." };
}

export async function publishCourse(courseId: string): Promise<void> { await requireAdmin(); await (await getSupabase()).rpc("publish_course", { p_course: courseId }); refresh(); }
export async function publishProject(projectId: string): Promise<void> { await requireAdmin(); await (await getSupabase()).rpc("publish_project", { p_project: projectId }); refresh(); }
export async function publishTask(taskId: string): Promise<void> { await requireAdmin(); await (await getSupabase()).rpc("publish_task", { p_task: taskId }); refresh(); }
export async function publishCohort(cohortId: string): Promise<void> { await requireAdmin(); await (await getSupabase()).rpc("publish_cohort", { p_cohort: cohortId }); refresh(); }
export async function archiveCohort(cohortId: string): Promise<void> { await requireAdmin(); await (await getSupabase()).rpc("archive_cohort", { p_cohort: cohortId }); refresh(); }

// ---------------------------------------------------------------- projects
export async function createProject(courseId: string, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = projectSchema.safeParse(clean(fd));
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  const { data, error } = await (await getSupabase()).from("projects")
    .insert({ course_id: courseId, title: v.title, slug: v.slug, summary: v.summary, weight: v.weight, repo_name: v.repoName ?? null, pdf_url: v.pdfUrl ?? null })
    .select("id").single();
  if (error?.code === "23505") return { message: "Check the highlighted fields.", fieldErrors: { slug: ["Another project in this course already uses that slug."] } };
  if (error || !data) return dbFail(error ?? ({ code: "" } as PostgrestError));
  refresh();
  redirect(`/courses/${courseId}/projects/${data.id}`);
}

export async function updateProject(projectId: string, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = projectSchema.omit({ slug: true }).safeParse(clean(fd));
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  const { error } = await (await getSupabase()).from("projects").update({ title: v.title, summary: v.summary, weight: v.weight, repo_name: v.repoName ?? null, pdf_url: v.pdfUrl ?? null }).eq("id", projectId);
  if (error) return dbFail(error);
  refresh();
  return { ok: true, message: "Project saved." };
}

export async function saveProjectContent(projectId: string, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = projectContentSchema.safeParse(clean(fd));
  if (!parsed.success) return invalid(parsed.error);
  const { error } = await (await getSupabase()).from("projects").update({ notes_markdown: parsed.data.notesMarkdown, instructions_markdown: parsed.data.instructionsMarkdown }).eq("id", projectId);
  if (error) return dbFail(error);
  refresh();
  return { ok: true, message: "Notes and instructions saved." };
}

export type ReorderResult = { ok: boolean; message: string };

export async function reorderProjects(courseId: string, ids: string[]): Promise<ReorderResult> {
  await requireAdmin();
  const { error } = await (await getSupabase()).rpc("reorder_projects", { p_course: courseId, p_ids: ids });
  if (error) return { ok: false, message: "The new order couldn't be saved, so the list was put back. Please try again." };
  refresh();
  return { ok: true, message: "Order saved. Cohort schedules using this course were re-dated to match." };
}

// ---------------------------------------------------------------- tasks
const taskColumns = (v: ReturnType<typeof taskSchema.parse>) => ({
  title: v.title, description_markdown: v.descriptionMarkdown, kind: v.kind, judging_mode: v.judgingMode, language_runtime: v.languageRuntime,
  entry_files: v.entryFiles, dependencies: v.dependencies, show_test_cases: v.showTestCases, time_limit_ms: v.timeLimitMs,
  memory_limit_mb: v.memoryLimitMb, complexity_check_enabled: v.complexityCheckEnabled,
});

/** Creates the task and returns its id. The form then uploads any reference images and navigates, so nothing the user typed is lost on errors. */
export async function createTask(projectId: string, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = taskSchema.safeParse(clean(fd));
  if (!parsed.success) return invalid(parsed.error);
  const { data, error } = await (await getSupabase()).from("tasks").insert({ project_id: projectId, ...taskColumns(parsed.data) }).select("id").single();
  if (error || !data) return dbFail(error ?? ({ code: "" } as PostgrestError));
  refresh();
  return { ok: true, message: "Task created.", data: { taskId: data.id } };
}

export async function updateTask(taskId: string, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = taskSchema.safeParse(clean(fd));
  if (!parsed.success) return invalid(parsed.error);
  const { error } = await (await getSupabase()).from("tasks").update(taskColumns(parsed.data)).eq("id", taskId);
  if (error) return dbFail(error);
  refresh();
  return { ok: true, message: "Task saved." };
}

export async function reorderTasks(projectId: string, ids: string[]): Promise<ReorderResult> {
  await requireAdmin();
  const { error } = await (await getSupabase()).rpc("reorder_tasks", { p_project: projectId, p_ids: ids });
  if (error) return { ok: false, message: "The new order couldn't be saved, so the list was put back. Please try again." };
  refresh();
  return { ok: true, message: "Order saved." };
}

export async function saveTestCase(base: string, taskId: string, caseId: string | null, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const sb = await getSupabase();
  const { data: task } = await sb.from("tasks").select("kind").eq("id", taskId).maybeSingle();
  if (!task) return { message: "That task no longer exists." };
  const parsed = testCaseSchema.safeParse({ ...clean(fd), kind: task.kind }); // kind always comes from the task, never the browser
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  const row = { task_id: taskId, name: v.name, kind: v.kind, input_spec: v.inputSpec, expected_spec: v.expectedSpec, weight: v.weight, is_visible: v.isVisible, sort_order: v.sortOrder };
  const { error } = caseId ? await sb.from("test_cases").update(row).eq("id", caseId) : await sb.from("test_cases").insert(row);
  if (error) return dbFail(error);
  refresh();
  redirect(`${base}/tests`);
}
export async function deleteTestCase(taskId: string, caseId: string): Promise<void> { await requireAdmin(); await (await getSupabase()).from("test_cases").delete().eq("id", caseId).eq("task_id", taskId); refresh(); }

export async function saveRubricCriterion(base: string, taskId: string, criterionId: string | null, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = rubricCriterionSchema.safeParse(clean(fd));
  if (!parsed.success) return invalid(parsed.error);
  const sb = await getSupabase();
  const row = { task_id: taskId, label: parsed.data.label, description: parsed.data.description, weight: parsed.data.weight };
  const { error } = criterionId ? await sb.from("rubric_criteria").update(row).eq("id", criterionId) : await sb.from("rubric_criteria").insert(row);
  if (error) return dbFail(error);
  refresh();
  redirect(`${base}/rubric`);
}
export async function deleteRubricCriterion(taskId: string, id: string): Promise<void> { await requireAdmin(); await (await getSupabase()).from("rubric_criteria").delete().eq("id", id).eq("task_id", taskId); refresh(); }

export async function saveReferenceSolution(taskId: string, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = referenceSolutionSchema.safeParse(clean(fd));
  if (!parsed.success) return invalid(parsed.error);
  const { error } = await (await getSupabase()).from("task_reference_solutions").upsert({ task_id: taskId, files: parsed.data.files });
  if (error) return dbFail(error);
  refresh();
  return { ok: true, message: "Reference solution saved. It stays private to administrators." };
}

// ---------------------------------------------------------------- reference images
const BUCKET = "task-reference-images";

/** One image per request (keeps each upload under platform body limits). The type is checked from the file's bytes. */
export async function uploadTaskImage(taskId: string, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { message: "Choose an image to upload." };
  const caption = imageCaptionSchema.safeParse(String(fd.get("caption") ?? ""));
  if (!caption.success) return { message: caption.error.issues[0]?.message ?? "Invalid caption." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkReferenceImage({ name: file.name, size: file.size }, bytes);
  if (!check.ok) return { message: check.message };

  const sb = await getSupabase();
  const { count } = await sb.from("task_reference_images").select("*", { count: "exact", head: true }).eq("task_id", taskId);
  if ((count ?? 0) >= REFERENCE_IMAGES.maxPerTask) return { message: `A task can have at most ${REFERENCE_IMAGES.maxPerTask} reference images.` };

  const path = `${taskId}/${crypto.randomUUID()}.${check.extension}`;
  const up = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: check.type, upsert: false });
  if (up.error) return { message: `${file.name} couldn't be uploaded. Please try again.` };
  const { error } = await sb.from("task_reference_images").insert({
    task_id: taskId, storage_path: path, filename: file.name.slice(0, 200), content_type: check.type, size_bytes: file.size, caption: caption.data, sort_order: count ?? 0,
  });
  if (error) {
    await sb.storage.from(BUCKET).remove([path]); // never leave an orphaned file behind
    return dbFail(error);
  }
  refresh();
  return { ok: true, message: `${file.name} uploaded.` };
}

export async function deleteTaskImage(taskId: string, imageId: string): Promise<void> {
  await requireAdmin();
  const sb = await getSupabase();
  const { data } = await sb.from("task_reference_images").select("storage_path").eq("id", imageId).eq("task_id", taskId).maybeSingle();
  if (!data) return;
  await sb.storage.from(BUCKET).remove([data.storage_path]);
  await sb.from("task_reference_images").delete().eq("id", imageId);
  refresh();
}

// ---------------------------------------------------------------- calendar and per-course settings
export async function rescheduleCourse(ccId: string): Promise<void> { await requireAdmin(); await (await getSupabase()).rpc("reschedule_safely", { p_cc: ccId }); refresh(); }

export async function setCourseSettings(ccId: string, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = courseSettingsSchema.safeParse(clean(fd));
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  const { error } = await (await getSupabase()).rpc("admin_set_course_settings", { p_cc: ccId, p_start: v.courseStartDate, p_unlock: v.unlockTimeUtc, p_phase1: v.phase1Hours, p_phase2: v.phase2Hours });
  if (error) return dbFail(error);
  refresh();
  return { ok: true, message: "Course settings saved and its schedule was recalculated. Hand-edited dates were kept, and in a live cohort projects that already unlocked were not moved." };
}

export async function saveProjectDates(base: string, cpId: string, _p: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const parsed = projectDatesSchema.safeParse(clean(fd));
  if (!parsed.success) return invalid(parsed.error);
  const tz = adminTz(me);
  const [u, p1, p2] = [parsed.data.unlockAt, parsed.data.phase1EndsAt, parsed.data.phase2EndsAt].map((l) => zonedLocalToUtc(l, tz));
  if (!u || !p1 || !p2) return { message: "Those dates aren't valid." };
  const { error } = await (await getSupabase()).rpc("admin_set_project_dates", { p_cp: cpId, p_unlock: u.toISOString(), p_phase1: p1.toISOString(), p_phase2: p2.toISOString() });
  if (error) return dbFail(error);
  refresh();
  redirect(`${base}/schedule`);
}
export async function unlockProjectDates(cpId: string): Promise<void> { await requireAdmin(); await (await getSupabase()).rpc("admin_unlock_project_dates", { p_cp: cpId }); refresh(); }

/** scope: COURSE (needs ccId), COHORT (every course in the cohort) or GLOBAL (all cohorts). */
export async function addHoliday(cohortId: string | null, ccId: string | null, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = holidaySchema.safeParse(clean(fd));
  if (!parsed.success) return invalid(parsed.error);
  const { scope, date, label, shift } = parsed.data;
  if (scope === "COURSE" && !ccId) return { message: "Open a course to add a course-specific holiday." };
  if (scope === "COHORT" && !cohortId) return { message: "Open a cohort to add a cohort-wide holiday." };
  const { data, error } = await (await getSupabase()).rpc("admin_add_holiday", {
    p_cohort: scope === "COHORT" ? cohortId : null, p_date: date, p_label: label, p_shift: shift, p_cc: scope === "COURSE" ? ccId : null,
  });
  if (error) return dbFail(error, { message: "That scope already has a holiday on that date." });
  refresh();
  return { ok: true, message: shift ? `Holiday added. ${data ?? 0} project date(s) moved.` : "Holiday added. Existing project dates were not changed." };
}
export async function deleteHoliday(id: string): Promise<void> { await requireAdmin(); await (await getSupabase()).from("holidays").delete().eq("id", id); refresh(); }

export async function createEvent(cohortId: string, ccId: string | null, _p: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const parsed = eventSchema.safeParse(clean(fd));
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  if (v.scope === "COURSE" && !ccId) return { message: "Open a course to add a course-specific event." };
  const tz = adminTz(me);
  const starts = zonedLocalToUtc(v.startsAt, tz), ends = zonedLocalToUtc(v.endsAt, tz);
  if (!starts || !ends) return { message: "Those times aren't valid." };
  const { error } = await (await getSupabase()).from("calendar_events").insert({
    cohort_id: cohortId, cohort_course_id: v.scope === "COURSE" ? ccId : null, title: v.title, description: v.description, event_type: v.eventType,
    starts_at: starts.toISOString(), ends_at: ends.toISOString(), location_or_link: v.locationOrLink ?? null, created_by: me.id,
  });
  if (error) return dbFail(error);
  refresh();
  return { ok: true, message: "Event added." };
}
export async function deleteEvent(id: string): Promise<void> { await requireAdmin(); await (await getSupabase()).from("calendar_events").delete().eq("id", id); refresh(); }

export async function cloneCohort(sourceId: string, _p: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const raw = clean(fd);
  const parsed = cloneCohortSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  const starts: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (k.startsWith("start_") && /^\d{4}-\d{2}-\d{2}$/.test(String(v))) starts[k.slice(6)] = String(v);
  const { data, error } = await (await getSupabase()).rpc("clone_cohort", { p_source: sourceId, p_name: parsed.data.name, p_start: parsed.data.startDate, p_course_starts: starts });
  if (error || !data) return dbFail(error ?? ({ code: "" } as PostgrestError));
  refresh();
  redirect(`/cohorts/${data}`);
}
