import Link from "next/link";
import { Download } from "lucide-react";
import { buttonVariants, EmptyState, PageHeader } from "@/shared/src/ui";
import { SortableList } from "@/components/sortable-list";
import { getSupabase } from "@/lib/supabase";
import { reorderProjects } from "@/lib/content-actions";

export const metadata = { title: "Curriculum" };

export default async function Curriculum({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data } = await (await getSupabase()).from("projects").select("id, title, slug, weight, status, tasks(id)").eq("course_id", id).order("sequence_no");
  const actions = (
    <div className="flex flex-wrap gap-2">
      {/* A plain link to a file route: the browser downloads the PDF. */}
      <a href={`/courses/${id}/curriculum/export`} download className={buttonVariants({ variant: "outline" })}><Download aria-hidden className="size-4" /> Export curriculum</a>
      <Link href={`/courses/${id}/projects/new`} className={buttonVariants()}>New project</Link>
    </div>
  );
  const items = (data ?? []).map((p) => ({
    id: p.id, title: p.title, href: `/courses/${id}/projects/${p.id}`, status: p.status,
    meta: `${(p.tasks as unknown[] | null)?.length ?? 0} tasks`,
    actions: [{ label: "Preview", href: `/courses/${id}/projects/${p.id}/preview` }],
  }));
  return (
    <>
      <PageHeader level={2} title="Curriculum" description="The projects of this course, in the order students work through them. Cohorts schedule them one per project day." actions={actions} />
      {items.length === 0 ? <EmptyState title="No projects yet" action={<Link href={`/courses/${id}/projects/new`} className={buttonVariants()}>New project</Link>}>Each project has learning notes, instructions and tasks.</EmptyState> : <SortableList items={items} action={reorderProjects.bind(null, id)} noun="project" />}
    </>
  );
}
