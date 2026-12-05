import Link from "next/link";
import { Alert, PageHeader } from "@/shared/src/ui";
import { ActionForm, FormInput } from "@/shared/src/ui/action-form";
import { requireAdmin } from "@/lib/guards";
import { getSupabase } from "@/lib/supabase";
import { cloneCohort } from "@/lib/content-actions";

export const metadata = { title: "Clone cohort" };
const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v) ?? null;

export default async function Clone({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const sb = await getSupabase();
  const [{ data: cohort }, { data: ccs }] = await Promise.all([
    sb.from("cohorts").select("name").eq("id", id).single(),
    sb.from("cohort_courses").select("course_id, courses(name)").eq("cohort_id", id),
  ]);
  return (
    <>
      <Link href={`/cohorts/${id}`} className="text-sm font-bold underline">Back to cohort</Link>
      <PageHeader level={2} title={`Clone ${cohort?.name}`} description="Creates a draft cohort with the same phase settings and courses, scheduled from the new start date." />
      <Alert tone="info" className="mb-5 max-w-xl">Students, moderator assignments, class links and calendar events are <strong>not</strong> copied. You review the schedule, enrol people, then publish.</Alert>
      <div className="max-w-xl rounded-card border border-line bg-white p-6">
        <ActionForm action={cloneCohort.bind(null, id)} submitLabel="Clone cohort" pendingLabel="Cloning…">
          <FormInput name="name" label="New cohort name" required />
          <FormInput name="startDate" label="Start date" type="date" required />
          {(ccs ?? []).map((c) => (<FormInput key={c.course_id} name={`start_${c.course_id}`} label={`${one(c.courses as { name: string } | { name: string }[] | null)?.name} start date`} type="date" hint="Optional. Leave blank to use the cohort start date." />))}
        </ActionForm>
      </div>
    </>
  );
}
