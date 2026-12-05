import { PageHeader } from "@/shared/src/ui";
import { MonthCalendar, type CalendarItem } from "@/components/month-calendar";
import { utcToZonedLocal } from "@/shared/src/time.ts";
import { requireAdmin } from "@/lib/guards";
import { adminTz } from "@/lib/tz";
import { getCohortCourse } from "@/lib/content-queries";
import { getSupabase } from "@/lib/supabase";

export const metadata = { title: "Calendar" };
const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v) ?? null;

export default async function CourseCalendar({ params, searchParams }: { params: Promise<{ id: string; ccId: string }>; searchParams: Promise<{ month?: string }> }) {
  const me = await requireAdmin();
  const tz = adminTz(me);
  const { id, ccId } = await params;
  const cc = await getCohortCourse(id, ccId);
  const { month: m } = await searchParams;
  const month = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : utcToZonedLocal(new Date(), tz).slice(0, 7);
  const sb = await getSupabase();
  const [{ data: cps }, { data: hol }, { data: ev }] = await Promise.all([
    sb.from("cohort_projects").select("unlock_at, phase1_ends_at, phase2_ends_at, projects(title)").eq("cohort_course_id", ccId),
    sb.from("holidays").select("date, label, cohort_id, cohort_course_id").or(`and(cohort_id.is.null,cohort_course_id.is.null),and(cohort_id.eq.${id},cohort_course_id.is.null),cohort_course_id.eq.${ccId}`),
    sb.from("calendar_events").select("title, starts_at, cohort_course_id").eq("cohort_id", id).or(`cohort_course_id.is.null,cohort_course_id.eq.${ccId}`),
  ]);
  const day = (iso: string) => utcToZonedLocal(iso, tz).slice(0, 10);
  const items: CalendarItem[] = [];
  for (const c of cps ?? []) {
    const t = one(c.projects as { title: string } | { title: string }[] | null)?.title ?? "Project";
    items.push({ date: day(c.unlock_at), label: `Unlock: ${t}`, tone: "unlock" }, { date: day(c.phase1_ends_at), label: `Phase 1 ends: ${t}`, tone: "deadline" }, { date: day(c.phase2_ends_at), label: `Phase 2 ends: ${t}`, tone: "deadline" });
  }
  for (const h of hol ?? []) items.push({ date: h.date, label: `${h.label}${h.cohort_course_id ? "" : h.cohort_id ? " (cohort)" : " (public)"}`, tone: "holiday" });
  for (const e of ev ?? []) items.push({ date: day(e.starts_at), label: `${e.title}${e.cohort_course_id ? "" : " (cohort)"}`, tone: "event" });
  return (
    <>
      <PageHeader level={3} title="Calendar" description={`${cc.courseName} in ${cc.cohortName}, in ${tz}: this course's project unlocks and deadlines, plus the holidays and events that apply to it (its own, the cohort's and public ones).`} />
      <MonthCalendar month={month} items={items.filter((i) => i.date.startsWith(month))} basePath={`/cohorts/${id}/courses/${ccId}/calendar`} />
    </>
  );
}
