import Link from "next/link";
import { Card } from "@/shared/src/ui";
import { ActionForm, FormInput } from "@/shared/src/ui/action-form";
import { getCohortCourse } from "@/lib/content-queries";
import { getSupabase } from "@/lib/supabase";
import { setCourseSettings } from "@/lib/content-actions";

export const metadata = { title: "Course settings" };

export default async function CourseSettings({ params }: { params: Promise<{ id: string; ccId: string }> }) {
  const { id, ccId } = await params;
  const cc = await getCohortCourse(id, ccId);
  const sb = await getSupabase();
  const [{ count: total }, { count: published }, { data: mods }] = await Promise.all([
    sb.from("projects").select("*", { count: "exact", head: true }).eq("course_id", cc.course_id),
    sb.from("projects").select("*", { count: "exact", head: true }).eq("course_id", cc.course_id).eq("status", "PUBLISHED"),
    sb.from("moderator_assignments").select("profiles(name)").eq("cohort_course_id", ccId),
  ]);
  const names = (mods ?? []).map((m) => (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles)?.name).filter(Boolean);
  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      <Card>
        <h3 className="mb-1 font-display text-lg font-extrabold">Settings for this course in this cohort</h3>
        <p className="mb-4 text-sm text-steel">These belong to this course only. Other courses in the cohort keep their own.</p>
        <ActionForm action={setCourseSettings.bind(null, ccId)} submitLabel="Save settings" pendingLabel="Saving and rescheduling…">
          <FormInput name="courseStartDate" label="Course start date" type="date" required defaultValue={cc.course_start_date} />
          <FormInput name="unlockTimeUtc" label="Daily unlock time (UTC)" type="time" required defaultValue={cc.unlock_time_utc.slice(0, 5)} hint="05:00 UTC is 06:00 in Lagos." />
          <div className="grid gap-5 sm:grid-cols-2">
            <FormInput name="phase1Hours" label="Phase 1 length (hours)" type="number" min="1" max="720" required defaultValue={String(cc.phase1_hours)} hint="Full score." />
            <FormInput name="phase2Hours" label="Phase 2 length (hours)" type="number" min="1" max="720" required defaultValue={String(cc.phase2_hours)} hint="Starts when Phase 1 ends." />
          </div>
        </ActionForm>
      </Card>
      <div className="space-y-4">
        <Card className="text-sm">
          <h3 className="mb-2 font-display text-lg font-extrabold">Projects</h3>
          <p>{published ?? 0} of {total ?? 0} projects are published. They are scheduled from the course curriculum, in order.</p>
          <Link href={`/courses/${cc.course_id}/curriculum`} className="mt-2 inline-flex min-h-11 items-center font-bold underline">Open the curriculum</Link>
        </Card>
        <Card className="text-sm">
          <h3 className="mb-2 font-display text-lg font-extrabold">Moderators</h3>
          {names.length ? <p>{names.join(", ")}</p> : <p className="text-steel">No moderator is assigned to this course yet.</p>}
          <Link href={`/cohorts/${id}/people`} className="mt-2 inline-flex min-h-11 items-center font-bold underline">Manage people</Link>
        </Card>
      </div>
    </div>
  );
}
