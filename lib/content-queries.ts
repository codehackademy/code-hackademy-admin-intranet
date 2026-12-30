import { notFound } from "next/navigation";
import type { Problem } from "@/components/problems-panel";
import { getSupabase } from "./supabase";

export async function getCourse(id: string) {
  const { data } = await (await getSupabase()).from("courses").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  return data as { id: string; name: string; slug: string; description: string; runtime_stack: string; status: string };
}
export async function getProject(id: string, courseId: string) {
  const { data } = await (await getSupabase()).from("projects").select("*").eq("id", id).eq("course_id", courseId).maybeSingle();
  if (!data) notFound();
  return data as { id: string; course_id: string; title: string; slug: string; summary: string; notes_markdown: string; instructions_markdown: string; pdf_url: string | null; weight: number; repo_name: string | null; status: string };
}
export async function getTask(id: string, projectId: string) {
  const { data } = await (await getSupabase()).from("tasks").select("*").eq("id", id).eq("project_id", projectId).maybeSingle();
  if (!data) notFound();
  return data as {
    github_config_id: string | null; github_task_folder: string | null; id: string; project_id: string; title: string; description_markdown: string; kind: string; judging_mode: string; language_runtime: string;
    entry_files: string[]; dependencies: string[]; show_test_cases: string; time_limit_ms: number; memory_limit_mb: number; complexity_check_enabled: boolean; status: string;
  };
}
/** Publish-check problems from the database (the same checks the publish action enforces). */
export async function problems(fn: string, args: Record<string, string>): Promise<Problem[]> {
  const { data } = await (await getSupabase()).rpc(fn, args);
  return (data ?? []) as Problem[];
}

export type CohortCourse = {
  id: string; cohort_id: string; course_id: string; course_start_date: string; unlock_time_utc: string; phase1_hours: number; phase2_hours: number;
  courseName: string; courseRuntime: string; courseStatus: string; cohortName: string;
};
/** One course inside one cohort: its own start date, unlock time, phase lengths, schedule, holidays and events. */
export async function getCohortCourse(cohortId: string, ccId: string): Promise<CohortCourse> {
  const { data } = await (await getSupabase()).from("cohort_courses").select("id, cohort_id, course_id, course_start_date, unlock_time_utc, phase1_hours, phase2_hours, courses(name, runtime_stack, status), cohorts(name)").eq("id", ccId).eq("cohort_id", cohortId).maybeSingle();
  if (!data) notFound();
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v) as T;
  const c = one(data.courses as { name: string; runtime_stack: string; status: string } | { name: string; runtime_stack: string; status: string }[] | null);
  const h = one(data.cohorts as { name: string } | { name: string }[] | null);
  return { ...(data as unknown as CohortCourse), courseName: c.name, courseRuntime: c.runtime_stack, courseStatus: c.status, cohortName: h.name };
}
