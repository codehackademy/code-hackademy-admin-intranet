import { z } from "zod";

/** Which project, or which task of a project, a class link is attached to. Pure logic so it can be tested; the database checks it again. */

type One<T> = T | T[] | null | undefined;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export type TargetRow = {
  id: string;
  unlock_at: string;
  projects: One<{ title: string; tasks: Array<{ id: string; title: string; sequence_no: number }> | null }>;
  cohort_courses: One<{ cohorts: One<{ name: string }>; courses: One<{ name: string }> }>;
};
export type TargetOption = { value: string; label: string };

const uuid = z.uuid();

/** "cp:<cohortProjectId>" for a whole project, "task:<cohortProjectId>:<taskId>" for one task. Anything else is refused. */
export function parseTarget(v: unknown): { cohortProjectId: string; taskId: string | null } | null {
  if (typeof v !== "string") return null;
  const parts = v.split(":");
  if (parts[0] === "cp" && parts.length === 2 && uuid.safeParse(parts[1]).success) return { cohortProjectId: parts[1]!, taskId: null };
  if (parts[0] === "task" && parts.length === 3 && uuid.safeParse(parts[1]).success && uuid.safeParse(parts[2]).success) return { cohortProjectId: parts[1]!, taskId: parts[2]! };
  return null;
}

/** One option per project and one per task, labelled with course and cohort so same-named projects of different cohorts can be told apart. */
export function buildTargetOptions(rows: ReadonlyArray<TargetRow>): TargetOption[] {
  const out: TargetOption[] = [];
  for (const r of rows) {
    const p = one(r.projects);
    if (!p) continue;
    const cc = one(r.cohort_courses);
    const where = [one(cc?.courses)?.name, one(cc?.cohorts)?.name].filter(Boolean).join(" · ");
    const prefix = where ? `${where} · ${p.title}` : p.title;
    out.push({ value: `cp:${r.id}`, label: `${prefix} (whole project)` });
    for (const t of [...(p.tasks ?? [])].sort((a, b) => a.sequence_no - b.sequence_no)) out.push({ value: `task:${r.id}:${t.id}`, label: `${prefix} › ${t.title}` });
  }
  return out;
}
