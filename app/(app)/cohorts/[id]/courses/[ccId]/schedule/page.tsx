import Link from "next/link";
import { Badge, Card, EmptyState, PageHeader } from "@/shared/src/ui";
import { formatInTimeZone } from "@/shared/src/time.ts";
import { requireAdmin } from "@/lib/guards";
import { adminTz } from "@/lib/tz";
import { getCohortCourse } from "@/lib/content-queries";
import { getSupabase } from "@/lib/supabase";
import { rescheduleCourse, unlockProjectDates } from "@/lib/content-actions";

export const metadata = { title: "Schedule" };
const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v) ?? null;

export default async function Schedule({ params }: { params: Promise<{ id: string; ccId: string }> }) {
  const me = await requireAdmin();
  const tz = adminTz(me);
  const { id, ccId } = await params;
  const cc = await getCohortCourse(id, ccId);
  const { data: cps } = await (await getSupabase()).from("cohort_projects").select("id, unlock_at, phase1_ends_at, phase2_ends_at, dates_locked, projects(title, sequence_no, status)").eq("cohort_course_id", ccId);
  const rows = (cps ?? []).map((c) => ({ ...c, p: one(c.projects as { title: string; sequence_no: number; status: string } | { title: string; sequence_no: number; status: string }[] | null) })).sort((a, b) => (a.p?.sequence_no ?? 0) - (b.p?.sequence_no ?? 0));
  const f = (d: string) => formatInTimeZone(d, tz, { withDate: true });
  const base = `/cohorts/${id}/courses/${ccId}`;
  return (
    <>
      <PageHeader
        title="Schedule"
        description={`${cc.courseName} in ${cc.cohortName}. Times are shown in ${tz}. Projects run Monday to Friday in curriculum order, skipping this course's holidays, the cohort's shared holidays and public holidays.`}
        actions={<form action={rescheduleCourse.bind(null, ccId)}><button type="submit" className="min-h-11 rounded-ui border-2 border-ink px-4 text-sm font-bold">Re-run schedule</button></form>}
      />
      {rows.length === 0 ? <EmptyState title="Nothing scheduled">This course has no projects yet, or the schedule hasn&rsquo;t run. Use Re-run schedule once the curriculum has projects.</EmptyState> : (
        <div className="overflow-x-auto rounded-card border border-line bg-white">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="border-b border-line bg-paper text-steel"><tr><th className="px-4 py-3">#</th><th className="px-4 py-3">Project</th><th className="px-4 py-3">Unlocks</th><th className="px-4 py-3">Phase 1 ends</th><th className="px-4 py-3">Phase 2 ends</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono text-xs">{r.p?.sequence_no}</td>
                  <td className="px-4 py-3"><p className="font-bold">{r.p?.title}</p>{r.p?.status !== "PUBLISHED" ? <Badge className="mt-1 whitespace-nowrap">Draft: hidden from students</Badge> : null}</td>
                  <td className="whitespace-nowrap px-4 py-3">{f(r.unlock_at)}</td><td className="whitespace-nowrap px-4 py-3">{f(r.phase1_ends_at)}</td><td className="whitespace-nowrap px-4 py-3">{f(r.phase2_ends_at)}</td>
                  <td className="px-4 py-3"><div className="flex flex-wrap items-center gap-3">
                    {r.dates_locked ? <Badge tone="warning">Hand-edited</Badge> : null}
                    <Link href={`${base}/schedule/${r.id}`} className="inline-flex min-h-11 items-center font-bold underline">Edit dates</Link>
                    {r.dates_locked ? <form action={unlockProjectDates.bind(null, r.id)}><button type="submit" className="min-h-11 text-xs font-bold underline">Release lock</button></form> : null}
                  </div></td>
                </tr>))}
            </tbody>
          </table>
        </div>
      )}
      <Card className="mt-6 text-sm text-steel">Hand-edited dates are kept when you re-run the schedule or add a holiday with &ldquo;Shift later projects&rdquo;. In a live cohort, projects that have already unlocked are never moved automatically. Project recounting arrives with scoring.</Card>
    </>
  );
}
