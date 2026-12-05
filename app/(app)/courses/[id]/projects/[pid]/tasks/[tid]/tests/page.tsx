import Link from "next/link";
import { Badge, Card, EmptyState } from "@/shared/src/ui";
import { ActionForm, FormCheckbox, FormInput, FormSelect, FormTextarea } from "@/shared/src/ui/action-form";
import { COMPARISONS, type TaskKind } from "@/shared/src/constants.ts";
import { getTask } from "@/lib/content-queries";
import { getSupabase } from "@/lib/supabase";
import { deleteTestCase, saveTestCase } from "@/lib/content-actions";

export const metadata = { title: "Test cases" };

const EXAMPLES: Record<TaskKind, [string, string]> = {
  FUNCTION: ['{"function":"add","args":[2,3]}', '{"returns":5}'],
  STDIO: ['{"stdin":"2 3\\n"}', '{"stdout":"5"}'],
  HTTP: ['{"method":"GET","path":"/users","startCommand":"node src/server.js","port":3000}', '{"status":200,"jsonSchema":{"type":"array"}}'],
  BROWSER: ['{"page":"index.html","action":"click","selector":"#add"}', '{"selector":"#count","text":"1"}'],
  GIT: ['{"check":"repo_state"}', '{"minCommits":3,"branchesInclude":["feature"]}'],
};

export default async function TestCases({ params, searchParams }: { params: Promise<{ id: string; pid: string; tid: string }>; searchParams: Promise<{ edit?: string }> }) {
  const { id, pid, tid } = await params;
  const { edit } = await searchParams;
  const t = await getTask(tid, pid);
  const base = `/courses/${id}/projects/${pid}/tasks/${tid}`;
  const { data } = await (await getSupabase()).from("test_cases").select("*").eq("task_id", tid).order("sort_order").order("name");
  const cases = data ?? [];
  const cur = edit ? cases.find((c) => c.id === edit) : undefined;
  const ex = EXAMPLES[t.kind as TaskKind];
  const totalWeight = cases.reduce((s, c) => s + Number(c.weight), 0);
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
      <section aria-labelledby="tc-h" className="space-y-3">
        <h2 id="tc-h" className="font-display text-lg font-extrabold">Test cases ({cases.length})</h2>
        {cases.length === 0 ? <EmptyState title="No test cases yet">Arbiter tasks need at least one. Each case has a weight relative to the others.</EmptyState> : (
          <ul className="space-y-2">
            {cases.map((c) => (
              <li key={c.id}><Card className="p-4 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">{c.name}</p>
                  <div className="flex items-center gap-2"><Badge tone={c.is_visible ? "info" : "neutral"}>{c.is_visible ? "Visible" : "Hidden"}</Badge><Badge>{Math.round((Number(c.weight) / totalWeight) * 100)}% of score</Badge></div>
                </div>
                <pre className="mt-2 overflow-x-auto rounded-ui bg-paper p-2 font-mono text-xs">{JSON.stringify(c.input_spec)}{"\n→ "}{JSON.stringify(c.expected_spec)}</pre>
                <div className="mt-2 flex gap-4 text-sm">
                  <Link href={`${base}/tests?edit=${c.id}`} className="inline-flex min-h-11 items-center font-bold underline">Edit</Link>
                  <form action={deleteTestCase.bind(null, tid, c.id)}><button type="submit" className="min-h-11 font-bold text-danger underline">Delete</button></form>
                </div>
              </Card></li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="tf-h">
        <h2 id="tf-h" className="mb-3 font-display text-lg font-extrabold">{cur ? "Edit test case" : "Add a test case"}</h2>
        <Card>
          <ActionForm key={cur?.id ?? "new"} action={saveTestCase.bind(null, base, tid, cur?.id ?? null)} submitLabel={cur ? "Save test case" : "Add test case"}>
            <FormInput name="name" label="Name" required defaultValue={cur?.name} hint='e.g. "Returns the sum of two numbers"' />
            <FormTextarea name="inputSpec" label={`Input (${t.kind})`} required defaultValue={cur ? JSON.stringify(cur.input_spec, null, 2) : ex[0]} className="[&_textarea]:font-mono" hint="JSON. The example matches this task kind." />
            <FormTextarea name="expectedSpec" label="Expected result" required defaultValue={cur ? JSON.stringify(cur.expected_spec, null, 2) : ex[1]} className="[&_textarea]:font-mono" hint="JSON." />
            <FormSelect name="comparison" label="Comparison" defaultValue={String((cur?.expected_spec as { comparison?: string } | undefined)?.comparison ?? "")} placeholder="Default for this kind" options={COMPARISONS.map((c) => ({ value: c, label: c }))} />
            <div className="grid gap-5 sm:grid-cols-2">
              <FormInput name="weight" label="Weight" type="number" step="0.1" min="0.1" required defaultValue={String(cur?.weight ?? 1)} hint="Relative to the other cases." />
              <FormInput name="sortOrder" label="Order" type="number" defaultValue={String(cur?.sort_order ?? cases.length + 1)} />
            </div>
            <FormCheckbox name="isVisible" defaultChecked={cur ? cur.is_visible : true}>Visible to students (when the task shows visible cases).</FormCheckbox>
          </ActionForm>
          {cur ? <Link href={`${base}/tests`} className="mt-3 inline-flex min-h-11 items-center text-sm font-bold underline">Cancel editing</Link> : null}
        </Card>
      </section>
    </div>
  );
}
