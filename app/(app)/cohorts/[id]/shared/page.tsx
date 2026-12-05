import { Alert, PageHeader } from "@/shared/src/ui";
import { EventsManager } from "@/components/events-manager";
import { HolidaysManager } from "@/components/holidays-manager";
import { requireAdmin } from "@/lib/guards";
import { adminTz } from "@/lib/tz";

export const metadata = { title: "Shared calendar" };

export default async function SharedCalendar({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdmin();
  const { id } = await params;
  return (
    <>
      <PageHeader level={2} title="Shared calendar" description="Holidays and events that apply to every course in this cohort. Each course also has its own schedule, calendar, holidays and events: open a course from the Overview tab." />
      <Alert tone="info" className="mb-6 max-w-3xl">Use this page for things every course shares, such as a public holiday or a welcome event for the whole intake. Anything specific to one course belongs in that course&rsquo;s workspace.</Alert>
      <div className="space-y-12">
        <HolidaysManager mode="cohort" cohortId={id} />
        <EventsManager mode="cohort" cohortId={id} tz={adminTz(me)} />
      </div>
    </>
  );
}
