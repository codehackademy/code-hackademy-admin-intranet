import { PageHeader } from "@/shared/src/ui";
import { EventsManager } from "@/components/events-manager";
import { requireAdmin } from "@/lib/guards";
import { adminTz } from "@/lib/tz";
import { getCohortCourse } from "@/lib/content-queries";

export const metadata = { title: "Course events" };

export default async function CourseEvents({ params }: { params: Promise<{ id: string; ccId: string }> }) {
  const me = await requireAdmin();
  const { id, ccId } = await params;
  const cc = await getCohortCourse(id, ccId);
  return (<><PageHeader level={3} title="Events" description={`Classes, workshops, guest talks and meetups for ${cc.courseName} in ${cc.cohortName}. Times are in ${adminTz(me)}.`} /><EventsManager mode="course" cohortId={id} ccId={ccId} tz={adminTz(me)} /></>);
}
