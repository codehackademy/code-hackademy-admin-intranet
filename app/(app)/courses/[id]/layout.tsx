import Link from "next/link";
import { Badge } from "@/shared/src/ui";
import { TabsNav } from "@/components/tabs-nav";
import { requireAdmin } from "@/lib/guards";
import { getCourse } from "@/lib/content-queries";

export default async function CourseLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const c = await getCourse(id);
  return (
    <>
      <Link href="/courses" className="text-sm font-bold underline">All courses</Link>
      <div className="mt-2 flex flex-wrap items-center gap-3"><h1 className="font-display text-2xl font-black sm:text-3xl">{c.name}</h1><Badge tone={c.status === "PUBLISHED" ? "success" : "neutral"}>{c.status}</Badge></div>
      {/* Curriculum is the project list: there is no separate "Projects" tab. */}
      <TabsNav label="Course sections" tabs={[{ href: `/courses/${id}`, label: "Overview", exact: true }, { href: `/courses/${id}/curriculum`, label: "Curriculum" }]} />
      {children}
    </>
  );
}
