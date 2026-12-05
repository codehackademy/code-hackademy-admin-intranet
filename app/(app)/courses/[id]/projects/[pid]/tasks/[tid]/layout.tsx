import Link from "next/link";
import { Badge } from "@/shared/src/ui";
import { TabsNav, type Tab } from "@/components/tabs-nav";
import { getTask } from "@/lib/content-queries";

export default async function TaskLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string; pid: string; tid: string }> }) {
  const { id, pid, tid } = await params;
  const t = await getTask(tid, pid);
  const base = `/courses/${id}/projects/${pid}/tasks/${tid}`;
  const tabs: Tab[] = [{ href: base, label: "Settings", exact: true }];
  if (t.judging_mode === "ARBITER") tabs.push({ href: `${base}/tests`, label: "Test cases" }, { href: `${base}/reference`, label: "Reference solution" });
  else tabs.push({ href: `${base}/rubric`, label: "Rubric" });
  return (
    <>
      <Link href={`/courses/${id}/projects/${pid}/tasks`} className="text-sm font-bold underline">All tasks</Link>
      <div className="mt-2 flex flex-wrap items-center gap-3"><h3 className="font-display text-xl font-black">{t.title}</h3><Badge tone="brand">{t.judging_mode}</Badge><Badge tone={t.status === "PUBLISHED" ? "success" : "neutral"}>{t.status}</Badge></div>
      <TabsNav label="Task sections" tabs={tabs} />
      {children}
    </>
  );
}
