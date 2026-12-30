import Link from "next/link";
import { buttonVariants, EmptyState, PageHeader } from "@/shared/src/ui";
import { SortableList } from "@/components/sortable-list";
import { getSupabase } from "@/lib/supabase";
import { reorderTasks } from "@/lib/content-actions";

export const metadata = { title: "Tasks" };

export default async function Tasks({ params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const { data } = await (await getSupabase()).from("tasks").select("id, title, kind, judging_mode, status, github_task_folder").eq("project_id", pid).order("sequence_no");
  const add = <Link href={`/courses/${id}/projects/${pid}/tasks/new`} className={buttonVariants()}>New task</Link>;
  const items = (data ?? []).map((t) => ({ id: t.id, title: t.title, href: `/courses/${id}/projects/${pid}/tasks/${t.id}`, meta: [t.judging_mode,t.kind,t.github_task_folder].filter(Boolean).join(" · "), status: t.status }));
  return (
    <>
      <PageHeader level={2} title="Tasks" description="Every task in a project counts equally towards the project score." actions={add} />
      {items.length === 0 ? <EmptyState title="No tasks yet" action={add}>A project needs at least one published task before it can be published.</EmptyState> : <SortableList items={items} action={reorderTasks.bind(null, pid)} noun="task" />}
    </>
  );
}
