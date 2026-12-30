import { SectionHeader } from "@/components/course-navigation";
import Link from "next/link";
import { Badge } from "@/shared/src/ui";
import { TabsNav } from "@/components/tabs-nav";
import { getProject } from "@/lib/content-queries";

export default async function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const p = await getProject(pid, id);
  const base = `/courses/${id}/projects/${pid}`;
  return (
    <>
      <SectionHeader level="project">
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3"><h1 className="font-display text-2xl font-black">{p.title}</h1><Badge tone={p.status === "PUBLISHED" ? "success" : "neutral"}>{p.status}</Badge></div>
        <Link href={`${base}/preview`} className="inline-flex min-h-11 items-center rounded-ui border-2 border-ink bg-white px-4 text-sm font-bold hover:bg-orange-soft">Preview as student</Link>
      </div>
      <TabsNav label="Project sections" tabs={[{ href: base, label: "Details", exact: true }, { href: `${base}/content`, label: "Notes and instructions" }, { href: `${base}/tasks`, label: "Tasks" }]} />
      </SectionHeader>
      {children}
    </>
  );
}
