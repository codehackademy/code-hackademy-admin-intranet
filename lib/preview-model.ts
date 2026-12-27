import { toTaskCases, visibleTestCases, type ProjectViewModel } from "@/shared/src/student/model.ts";
import type { JudgingMode, LanguageRuntime, ShowTestCases, TaskKind } from "@/shared/src/constants.ts";
import { taskImages } from "./images";
import { getSupabase } from "./supabase";

export type PreviewSchedule = { ccId: string; label: string };

/**
 * Builds the student project page model for an administrator, from the same fields students get.
 * Draft tasks are included so authors can review them; the toolbar says how many are published.
 */
export async function buildProjectPreview(projectId: string, ccId: string | undefined, tz: string) {
  const sb = await getSupabase();
  const { data: p } = await sb.from("projects").select("id, github_version_id, course_id, title, summary, notes_markdown, instructions_markdown, pdf_url, courses(name)").eq("id", projectId).maybeSingle();
  if (!p) return null;
  const courseName = (Array.isArray(p.courses) ? p.courses[0] : p.courses)?.name ?? "Course";

  const [{ data: tasks }, { data: cps }] = await Promise.all([
    sb.from("tasks").select("*").eq("project_id", projectId).order("sequence_no"),
    sb.from("cohort_projects").select("id, cohort_course_id, unlock_at, phase1_ends_at, phase2_ends_at, class_link_url, cohort_courses(cohorts(name), courses(name))").eq("project_id", projectId).order("unlock_at"),
  ]);
  const taskIds = (tasks ?? []).map((t) => t.id);
  const [{ data: cases }, images] = await Promise.all([
    !p.github_version_id && taskIds.length ? sb.from("test_cases").select("id, task_id, name, input_spec, expected_spec, is_visible, sort_order").in("task_id", taskIds).order("sort_order") : Promise.resolve({ data: [] as never[] }),
    taskImages(taskIds),
  ]);

  const schedules: PreviewSchedule[] = (cps ?? []).map((c) => {
    const cc = Array.isArray(c.cohort_courses) ? c.cohort_courses[0] : c.cohort_courses;
    const cohort = Array.isArray(cc?.cohorts) ? cc.cohorts[0] : cc?.cohorts;
    return { ccId: c.cohort_course_id, label: `${cohort?.name ?? "Cohort"}` };
  });
  const chosen = (cps ?? []).find((c) => c.cohort_course_id === ccId) ?? (cps ?? [])[0] ?? null;

  const model: ProjectViewModel = {
    project: { id: p.id, title: p.title, summary: p.summary ?? "", notesMarkdown: p.notes_markdown ?? "", instructionsMarkdown: p.instructions_markdown ?? "", pdfUrl: p.pdf_url },
    courseName,
    schedule: chosen ? { unlockAt: chosen.unlock_at, phase1EndsAt: chosen.phase1_ends_at, phase2EndsAt: chosen.phase2_ends_at, classLinkUrl: chosen.class_link_url } : null,
    timeZone: tz,
    tasks: (tasks ?? []).map((t) => {
      const mine = (cases ?? []).filter((c) => c.task_id === t.id);
      return {
        id: t.id, title: t.title, descriptionMarkdown: t.description_markdown ?? "", kind: t.kind as TaskKind, judgingMode: t.judging_mode as JudgingMode,
        languageRuntime: t.language_runtime as LanguageRuntime, entryFiles: t.entry_files ?? [], timeLimitMs: t.time_limit_ms, memoryLimitMb: t.memory_limit_mb,
        ...toTaskCases(t.show_test_cases as ShowTestCases, t.judging_mode as JudgingMode, visibleTestCases(t.show_test_cases as ShowTestCases, mine)),
        images: (images.get(t.id) ?? []).map((i) => ({ id: i.id, url: i.url, caption: i.caption })),
      };
    }),
  };
  return {
    model, schedules, chosenCcId: chosen?.cohort_course_id ?? null,
    taskStats: { total: (tasks ?? []).length, published: (tasks ?? []).filter((t) => t.status === "PUBLISHED").length },
  };
}
