import { PageHeader } from "@/shared/src/ui";
import { TaskCreateForm } from "@/components/task-create-form";

import { loadPin } from "@/lib/github-projects";

export const metadata = { title: "New task" };

export default async function NewTask({ params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const pin = await loadPin(pid);
  return (
    <>
      <PageHeader level={3} title="New task" description="Choose how it is judged first. Choose a GitHub test folder for Arbiter or add a rubric after saving a human review task. If something goes wrong, nothing you typed is lost." />
      <div className="max-w-3xl rounded-card border border-line bg-white p-6"><TaskCreateForm pin={pin} courseId={id} projectId={pid} /></div>
    </>
  );
}
