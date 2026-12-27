import { PageHeader } from "@/shared/src/ui";
import { ProjectFields } from "@/components/github-fields";
import { options } from "@/lib/github-projects";
import { ActionForm, FormInput } from "@/shared/src/ui/action-form";
import { createProject } from "@/lib/content-actions";

export const metadata = { title: "New project" };

export default async function NewProject({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const versions = await options();
  return (
    <>
      <PageHeader level={2} title="New project" description="Start with the basics. You add notes, instructions and tasks on the next screens." />
      <div className="max-w-xl rounded-card border border-line bg-white p-6">
        <ActionForm action={createProject.bind(null, id)} submitLabel="Create project">
          <FormInput name="title" label="Title" required />
          <FormInput name="slug" label="Slug" required hint="Lowercase letters, numbers and hyphens. Fixed once created." />
          <FormInput name="summary" label="Summary" hint="One or two sentences shown in the curriculum." />
          <FormInput name="weight" label="Weight" type="number" step="0.1" min="0.1" required defaultValue="1" hint="How much this project counts in the cumulative score." />
          <ProjectFields key={"new" + (versions?.[0]?.revision ?? "empty")} versions={versions} current={null} />
          <FormInput name="repoName" label="Repository name" hint="The repository students create, e.g. git-basics." />
        </ActionForm>
      </div>
    </>
  );
}
