import { Card } from "@/shared/src/ui";
import { ProjectFields } from "@/components/github-fields";
import { loadPin, options } from "@/lib/github-projects";
import { ActionForm, FormInput } from "@/shared/src/ui/action-form";
import { ProblemsPanel } from "@/components/problems-panel";
import { getProject, problems } from "@/lib/content-queries";
import { publishProject, updateProject } from "@/lib/content-actions";

export const metadata = { title: "Project" };

export default async function ProjectDetails({ params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const p = await getProject(pid, id);
  const probs = await problems("project_publish_problems", { p_project: pid });
  const current = await loadPin(pid);
  const versions = await options();
  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      <Card>
        <ActionForm action={updateProject.bind(null, pid)} submitLabel="Save project">
          <FormInput name="title" label="Title" required defaultValue={p.title} />
          <FormInput name="summary" label="Summary" defaultValue={p.summary} />
          <FormInput name="weight" label="Weight" type="number" step="0.1" min="0.1" required defaultValue={String(p.weight)} hint="Weight belongs to the project. Every task inside counts equally." />
          <ProjectFields key={(current?.id ?? "new") + (versions?.[0]?.revision ?? "empty")} versions={versions} current={current} />
          <FormInput name="repoName" label="Repository name" defaultValue={p.repo_name ?? ""} hint="The repository students create, e.g. git-basics." />
          <FormInput name="pdfUrl" label="PDF link" type="url" defaultValue={p.pdf_url ?? ""} hint="Optional https link to a PDF. File upload arrives with Cloudflare R2 storage." />
        </ActionForm>
      </Card>
      <ProblemsPanel noun="project" status={p.status} problems={probs} action={publishProject.bind(null, pid)} />
    </div>
  );
}
