import { PageHeader } from "@/shared/src/ui";
import { TaskCreateForm } from "@/components/task-create-form";

export const metadata = { title: "New task" };

export default async function NewTask({ params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  return (
    <>
      <PageHeader level={3} title="New task" description="Choose how it is judged first. Test cases (Arbiter) or a rubric (peer and moderator) come next. If something goes wrong, nothing you typed is lost." />
      <div className="max-w-3xl rounded-card border border-line bg-white p-6"><TaskCreateForm courseId={id} projectId={pid} /></div>
    </>
  );
}
