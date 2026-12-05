import { PageHeader } from "@/shared/src/ui";
import { HolidaysManager } from "@/components/holidays-manager";
import { requireAdmin } from "@/lib/guards";

export const metadata = { title: "Global holidays" };

export default async function GlobalHolidays() {
  await requireAdmin();
  return (<><PageHeader title="Global holidays" description="Public holidays that apply to every course in every cohort. Course-specific and cohort-wide holidays are added from the cohort. With 'Shift later projects', every cohort that isn't archived is rescheduled." /><HolidaysManager mode="global" /></>);
}
