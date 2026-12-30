import { Alert, Card } from "@/shared/src/ui";
import { ActionForm } from "@/shared/src/ui/action-form";
import { ProblemsPanel } from "@/components/problems-panel";
import { ReferenceImagesManager } from "@/components/reference-images";
import { TaskFormFields } from "@/components/task-form-fields";
import { getTask, problems } from "@/lib/content-queries";
import { taskImages } from "@/lib/images";
import { publishTask, updateTask } from "@/lib/content-actions";

import { ReferenceRun } from "@/components/reference-run";
import { loadPin } from "@/lib/github-projects";

export const metadata = { title: "Task settings" };

export default async function TaskSettings({ params, searchParams }: { params: Promise<{ id: string; pid: string; tid: string }>; searchParams: Promise<{ imageErrors?: string }> }) {
  const { pid, tid } = await params;
  const { imageErrors } = await searchParams;
  const t = await getTask(tid, pid);
  const [probs, images] = await Promise.all([problems("task_publish_problems", { p_task: tid }), taskImages([tid])]);
  const pin = await loadPin(pid);
  return (
    <div className="space-y-6">
      {imageErrors ? <Alert tone="warning">The task was created, but {imageErrors} reference image{imageErrors === "1" ? "" : "s"} could not be uploaded. Add {imageErrors === "1" ? "it" : "them"} again below.</Alert> : null}
      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <div className="space-y-6">
          <Card><ActionForm action={updateTask.bind(null, tid)} submitLabel="Save task"><TaskFormFields pin={pin} d={t} /></ActionForm></Card>
          <ReferenceImagesManager taskId={tid} images={images.get(tid) ?? []} />
        </div>
        <div className="space-y-6">
          {pin && t.status === "DRAFT" && t.judging_mode === "ARBITER" && t.github_config_id
            ? <ReferenceRun task={tid} config={t.github_config_id} /> : null}
          <ProblemsPanel noun="task" status={t.status} problems={probs} action={publishTask.bind(null, tid)} />
          <Card className="text-sm">
            <h2 className="mb-2 font-display text-lg font-extrabold">Phases for this task</h2>
            <p className="text-steel">Students complete this task in phases that start when the project unlocks for their cohort course:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li><strong>Phase 1</strong>: full score</li>
              <li><strong>Phase 2</strong>: 90% of the score</li>
              <li><strong>Phase 3</strong>: 75% of the score, no deadline</li>
            </ul>
            <p className="mt-2 text-steel">The length of Phases 1 and 2 is set per cohort course (Cohorts &rarr; the cohort &rarr; the course &rarr; Settings).</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
