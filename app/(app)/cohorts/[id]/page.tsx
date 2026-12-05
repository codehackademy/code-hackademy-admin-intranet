import Link from "next/link";
import { Card, EmptyState, buttonVariants } from "@/shared/src/ui";
import { ActionForm, FormInput, FormSelect } from "@/shared/src/ui/action-form";
import { ProblemsPanel } from "@/components/problems-panel";
import { addCourseToCohort } from "@/lib/admin-actions";
import { archiveCohort, publishCohort } from "@/lib/content-actions";
import { problems } from "@/lib/content-queries";
import { getSupabase } from "@/lib/supabase";

export const metadata = { title: "Cohort" };
const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v) ?? null;

export default async function CohortOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await getSupabase();
  const [{ data: cohort }, { data: ccs }, { data: courses }, probs] = await Promise.all([
    sb.from("cohorts").select("*").eq("id", id).single(),
    sb.from("cohort_courses").select("id, course_start_date, unlock_time_utc, phase1_hours, phase2_hours, courses(name, runtime_stack, status)").eq("cohort_id", id).order("course_start_date"),
    sb.from("courses").select("id, name").order("name"),
    problems("cohort_publish_problems", { p_cohort: id }),
  ]);
  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      <section aria-labelledby="c-h" className="space-y-4">
        <h2 id="c-h" className="font-display text-lg font-extrabold">Courses in this cohort</h2>
        <p className="-mt-2 text-sm text-steel">Each course runs independently: open its workspace for its settings, schedule, calendar, holidays and events.</p>
        {!ccs?.length ? <EmptyState title="No courses added yet">Add Backend, Frontend or both. Adding a course schedules all its projects automatically.</EmptyState> : (
          <ul className="space-y-3">
            {ccs.map((cc) => { const c = one(cc.courses as { name: string; runtime_stack: string; status: string } | { name: string; runtime_stack: string; status: string }[] | null); return (
              <li key={cc.id}><Card className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-display text-lg font-extrabold">{c?.name}</p><p className="font-mono text-xs text-steel">{c?.runtime_stack} · course {c?.status}</p></div><p className="text-sm"><span className="text-steel">Starts</span> <span className="font-bold">{cc.course_start_date}</span></p></div>
                <p className="font-mono text-xs text-steel">Unlock {String(cc.unlock_time_utc).slice(0, 5)} UTC · Phase 1 {cc.phase1_hours}h · Phase 2 {cc.phase2_hours}h</p>
                <Link href={`/cohorts/${id}/courses/${cc.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Open course workspace<span className="sr-only"> for {c?.name}</span></Link>
              </Card></li>
            ); })}
          </ul>
        )}
        <p className="text-sm text-steel">Cohort defaults for newly added courses: unlock {String(cohort?.unlock_time_utc).slice(0, 5)} UTC, Phase 1 {cohort?.phase1_hours}h, Phase 2 {cohort?.phase2_hours}h. Each course can change its own.</p>
        <div className="flex flex-wrap gap-3">
          <Link href={`/cohorts/${id}/clone`} className={buttonVariants({ variant: "outline" })}>Clone this cohort</Link>
          {cohort?.status === "ACTIVE" ? <form action={archiveCohort.bind(null, id)}><button type="submit" className={buttonVariants({ variant: "outline" })}>Archive cohort</button></form> : null}
        </div>
      </section>
      <section aria-label="Publishing and courses" className="space-y-6">
        <ProblemsPanel noun="cohort" status={cohort?.status} problems={probs} action={publishCohort.bind(null, id)} publishedLabel="ACTIVE" />
        <Card>
          <h2 className="mb-4 font-display text-lg font-extrabold">Add a course</h2>
          {!courses?.length ? <p className="text-sm text-steel">Create a course first.</p> : (
            <ActionForm action={addCourseToCohort} submitLabel="Add and schedule" pendingLabel="Scheduling…">
              <input type="hidden" name="cohortId" value={id} />
              <FormSelect name="courseId" label="Course" required options={courses.map((c) => ({ value: c.id, label: c.name }))} />
              <FormInput name="courseStartDate" label="Course start date" type="date" required defaultValue={cohort?.start_date} />
            </ActionForm>
          )}
        </Card>
      </section>
    </div>
  );
}
