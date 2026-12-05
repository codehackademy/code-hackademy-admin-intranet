import Link from "next/link";
import { Badge } from "@/shared/src/ui";
import { TabsNav } from "@/components/tabs-nav";
import { requireAdmin } from "@/lib/guards";
import { getCohortCourse } from "@/lib/content-queries";

export default async function CohortCourseLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string; ccId: string }> }) {
  await requireAdmin();
  const { id, ccId } = await params;
  const cc = await getCohortCourse(id, ccId);
  const b = `/cohorts/${id}/courses/${ccId}`;
  return (
    <>
      <Link href={`/cohorts/${id}`} className="text-sm font-bold underline">&larr; {cc.cohortName}</Link>
      <div className="mt-2 flex flex-wrap items-center gap-3"><h2 className="font-display text-2xl font-black sm:text-3xl">{cc.courseName}</h2><Badge tone="brand">Course in {cc.cohortName}</Badge></div>
      <p className="mt-1 text-sm text-steel">This course has its own settings, schedule, calendar, holidays and events within the cohort.</p>
      <TabsNav label="Course workspace sections" tabs={[{ href: b, label: "Settings", exact: true }, { href: `${b}/schedule`, label: "Schedule" }, { href: `${b}/calendar`, label: "Calendar" }, { href: `${b}/holidays`, label: "Holidays" }, { href: `${b}/events`, label: "Events" }]} />
      {children}
    </>
  );
}
