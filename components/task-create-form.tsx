"use client";

import type { Pin } from "@/lib/github-selection";
import { useRouter } from "next/navigation";
import { ActionForm } from "@/shared/src/ui/action-form";
import { createTask } from "@/lib/content-actions";
import { ImagePicker, uploadQueue, useImageQueue } from "./reference-images";
import { TaskFormFields } from "./task-form-fields";

/**
 * Creates a task and then uploads its reference images. If creation fails, every field (and every chosen image)
 * stays exactly as the user left it; only a successful creation navigates away.
 */
export function TaskCreateForm({ courseId, projectId, pin }: { pin: Pin|null; courseId: string; projectId: string }) {
  const router = useRouter();
  const queue = useImageQueue();
  return (
    <ActionForm
      action={createTask.bind(null, projectId)}
      submitLabel="Create task"
      pendingLabel="Creating…"
      onSuccess={async (state) => {
        const taskId = state.data?.taskId;
        if (!taskId) return;
        const { failed } = await uploadQueue(taskId, queue.items);
        queue.clear();
        router.push(`/courses/${courseId}/projects/${projectId}/tasks/${taskId}${failed.length ? `?imageErrors=${failed.length}` : ""}`);
      }}
    >
      <TaskFormFields pin={pin} />
      <ImagePicker queue={queue} />
    </ActionForm>
  );
}
