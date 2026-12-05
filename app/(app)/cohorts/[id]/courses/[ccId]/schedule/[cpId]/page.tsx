import { notFound } from "next/navigation";
import Link from "next/link";
import { Alert, PageHeader } from "@/shared/src/ui";
import { ActionForm, FormInput } from "@/shared/src/ui/action-form";
import { utcToZonedLocal } from "@/shared/src/time.ts";
import { requireAdmin } from "@/lib/guards";
import { adminTz } from "@/lib/tz";
import { getSupabase } from "@/lib/supabase";
import { saveProjectDates } from "@/lib/content-actions";

export const metadata = { title: "Edit project dates" };

export default async function EditDates({ params }: { params: Promise<{ id: string; ccId: string; cpId: string }> }) {
  const me = await requireAdmin();
  const tz = adminTz(me);
  const { id, ccId, cpId } = await params;
  const { data } = await (await getSupabase()).from("cohort_projects").select("id, unlock_at, phase1_ends_at, phase2_ends_at, projects(title)").eq("id", cpId).eq("cohort_course_id", ccId).maybeSingle();
  if (!data) notFound();
  const base = `/cohorts/${id}/courses/${ccId}`;
  const title = (Array.isArray(data.projects) ? data.projects[0] : data.projects)?.title;
  return (
    <>
      <Link href={`${base}/schedule`} className="text-sm font-bold underline">Back to schedule</Link>
      <PageHeader level={3} title={`Dates for ${title}`} description={`Enter times in ${tz}. Saving locks these dates so automatic rescheduling won't overwrite them.`} />
      <Alert tone="info" className="mb-5 max-w-xl">Changing a date never changes the phase of work students already submitted. Phases are frozen at submission time.</Alert>
      <div className="max-w-xl rounded-card border border-line bg-white p-6">
        <ActionForm action={saveProjectDates.bind(null, base, cpId)} submitLabel="Save dates">
          <FormInput name="unlockAt" label="Unlocks" type="datetime-local" required defaultValue={utcToZonedLocal(data.unlock_at, tz)} />
          <FormInput name="phase1EndsAt" label="Phase 1 ends" type="datetime-local" required defaultValue={utcToZonedLocal(data.phase1_ends_at, tz)} />
          <FormInput name="phase2EndsAt" label="Phase 2 ends" type="datetime-local" required defaultValue={utcToZonedLocal(data.phase2_ends_at, tz)} />
        </ActionForm>
      </div>
    </>
  );
}
