import { PageHeader } from "@/shared/src/ui";
import { HolidaysManager } from "@/components/holidays-manager";
import { getCohortCourse } from "@/lib/content-queries";

export const metadata = { title: "Course holidays" };

export default async function CourseHolidays({ params }: { params: Promise<{ id: string; ccId: string }> }) {
  const { id, ccId } = await params;
  const cc = await getCohortCourse(id, ccId);
  return (<><PageHeader level={3} title="Holidays" description={`Holidays for ${cc.courseName} in ${cc.cohortName}. New holidays apply to this course only by default; you can also share one with every course in the cohort, or make it a public holiday.`} /><HolidaysManager mode="course" cohortId={id} ccId={ccId} /></>);
}
