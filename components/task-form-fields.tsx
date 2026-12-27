"use client";

import { useState } from "react";
import type { Pin } from "@/lib/github-selection";
import { TaskFolder } from "./github-fields";
import { FormInput, FormSelect, FormTextarea, FormCheckbox } from "@/shared/src/ui/action-form";
import { JUDGING_MODES, KIND_LABELS, LANGUAGE_RUNTIMES, RUNTIME_LABELS, SHOW_TEST_CASES, TASK_KINDS } from "@/shared/src/constants.ts";
import { MarkdownField } from "./markdown-field";

type Defaults = Partial<{ github_task_folder:string|null; title: string; description_markdown: string; kind: string; judging_mode: string; language_runtime: string; entry_files: string[]; dependencies: string[]; show_test_cases: string; time_limit_ms: number; memory_limit_mb: number; complexity_check_enabled: boolean }>;

/** Shared by "New task" and "Task settings". */
export function TaskFormFields({ d = {}, pin }: { d?: Defaults; pin: Pin|null }) {
  const [mode,setMode] = useState(d.judging_mode ?? "");
  return (
    <>
      <FormInput name="title" label="Title" required defaultValue={d.title} />
      <MarkdownField name="descriptionMarkdown" label="Description" defaultValue={d.description_markdown} hint="What students must build. Markdown." />
      <div className="grid gap-5 sm:grid-cols-2">
        <FormSelect name="judgingMode" onChange={event=>setMode(event.currentTarget.value)} label="Judging mode" required defaultValue={d.judging_mode ?? ""} options={JUDGING_MODES.map((m) => ({ value: m, label: m === "ARBITER" ? "Arbiter (automatic tests)" : m === "PEER" ? "Peer review (rubric)" : "Moderator review (rubric)" }))} />
        <FormSelect name="kind" label="Task kind" required defaultValue={d.kind ?? ""} options={TASK_KINDS.map((k) => ({ value: k, label: KIND_LABELS[k] }))} />
        <FormSelect name="languageRuntime" label="Runtime" required defaultValue={d.language_runtime ?? ""} options={LANGUAGE_RUNTIMES.map((r) => ({ value: r, label: RUNTIME_LABELS[r] }))} />
        <FormSelect name="showTestCases" label="Test cases shown to students" required defaultValue={d.show_test_cases ?? "ALL"} options={SHOW_TEST_CASES.map((s) => ({ value: s, label: s === "ALL" ? "All test cases" : s === "SAMPLES_ONLY" ? "Only cases marked visible" : "None" }))} />
      </div>
      <TaskFolder key={mode+(pin?.id ?? "")} pin={pin} automatic={mode==="ARBITER"} selected={d.github_task_folder} />
      <FormTextarea name="entryFiles" label="Entry files" defaultValue={(d.entry_files ?? []).join("\n")} hint="One path per line, e.g. src/add.js. Required for Arbiter tasks (except Git)." className="[&_textarea]:font-mono" />
      <FormTextarea name="dependencies" label="Dependencies" defaultValue={(d.dependencies ?? []).join("\n")} hint="One per line, e.g. express@4. Optional." className="[&_textarea]:font-mono" />
      <div className="grid gap-5 sm:grid-cols-2">
        <FormInput name="timeLimitMs" label="Time limit (ms)" type="number" min="100" max="30000" required defaultValue={String(d.time_limit_ms ?? 2000)} />
        <FormInput name="memoryLimitMb" label="Memory limit (MB)" type="number" min="16" max="1024" required defaultValue={String(d.memory_limit_mb ?? 256)} />
      </div>
      <FormCheckbox name="complexityCheckEnabled" defaultChecked={d.complexity_check_enabled}>Add a complexity check (optional; measured by Arbiter when it is connected).</FormCheckbox>
    </>
  );
}
