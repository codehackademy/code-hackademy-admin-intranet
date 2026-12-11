import { buildTargetOptions, type TargetOption, type TargetRow } from "./class-link-targets";
import { getSupabase } from "./supabase";

type One<T> = T | T[] | null | undefined;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/** Projects and tasks the signed-in staff member may attach a class link to. Row Level Security limits them to their assigned cohort courses (all, for an admin). */
export async function getTargetOptions(): Promise<TargetOption[]> {
  const sb = await getSupabase();
  const { data } = await sb
    .from("cohort_projects")
    .select("id, unlock_at, projects(title, tasks(id, title, sequence_no)), cohort_courses(cohorts(name), courses(name))")
    .order("unlock_at", { ascending: false })
    .limit(400);
  return buildTargetOptions((data ?? []) as unknown as TargetRow[]);
}

export type ClassLinkRow = {
  id: string;
  title: string;
  url: string;
  startsAt: string | null;
  where: string;
  projectTitle: string;
  taskTitle: string | null;
};

type Raw = {
  id: string; title: string; url: string; starts_at: string | null;
  tasks: One<{ title: string }>;
  cohort_projects: One<{ projects: One<{ title: string }>; cohort_courses: One<{ cohorts: One<{ name: string }>; courses: One<{ name: string }> }> }>;
};

export async function getClassLinkRows(): Promise<ClassLinkRow[]> {
  const sb = await getSupabase();
  const { data } = await sb
    .from("class_links")
    .select("id, title, url, starts_at, tasks(title), cohort_projects(projects(title), cohort_courses(cohorts(name), courses(name)))")
    .order("created_at", { ascending: false })
    .limit(300);
  return ((data ?? []) as unknown as Raw[]).map((r) => {
    const cp = one(r.cohort_projects);
    const cc = one(cp?.cohort_courses);
    return {
      id: r.id, title: r.title, url: r.url, startsAt: r.starts_at,
      where: [one(cc?.courses)?.name, one(cc?.cohorts)?.name].filter(Boolean).join(" · "),
      projectTitle: one(cp?.projects)?.title ?? "Project", taskTitle: one(r.tasks)?.title ?? null,
    };
  });
}
