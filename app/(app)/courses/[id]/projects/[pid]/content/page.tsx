import { ActionForm } from "@/shared/src/ui/action-form";
import { MarkdownField } from "@/components/markdown-field";
import { getProject } from "@/lib/content-queries";
import { saveProjectContent } from "@/lib/content-actions";

export const metadata = { title: "Notes and instructions" };

export default async function ProjectContent({ params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const p = await getProject(pid, id);
  return (
    <div className="max-w-3xl rounded-card border border-line bg-white p-6">
      <ActionForm action={saveProjectContent.bind(null, pid)} submitLabel="Save content" className="space-y-8">
        <MarkdownField name="notesMarkdown" label="Learning notes" defaultValue={p.notes_markdown} hint="Markdown. Students read this before starting." />
        <MarkdownField name="instructionsMarkdown" label="Project instructions" defaultValue={p.instructions_markdown} hint="Markdown. Raw HTML is never rendered." />
      </ActionForm>
    </div>
  );
}
