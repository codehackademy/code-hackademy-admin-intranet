import Link from "next/link";
import { Badge, Card, EmptyState } from "@/shared/src/ui";
import { ActionForm, FormInput, FormTextarea } from "@/shared/src/ui/action-form";
import { getSupabase } from "@/lib/supabase";
import { deleteRubricCriterion, saveRubricCriterion } from "@/lib/content-actions";

export const metadata = { title: "Rubric" };

export default async function Rubric({ params, searchParams }: { params: Promise<{ id: string; pid: string; tid: string }>; searchParams: Promise<{ edit?: string }> }) {
  const { id, pid, tid } = await params;
  const { edit } = await searchParams;
  const base = `/courses/${id}/projects/${pid}/tasks/${tid}`;
  const { data } = await (await getSupabase()).from("rubric_criteria").select("*").eq("task_id", tid).order("sort_order").order("label");
  const rows = data ?? [];
  const cur = edit ? rows.find((r) => r.id === edit) : undefined;
  const total = rows.reduce((s, r) => s + Number(r.weight), 0);
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
      <section aria-labelledby="r-h" className="space-y-3">
        <h2 id="r-h" className="font-display text-lg font-extrabold">Rubric criteria ({rows.length})</h2>
        <p className="text-sm text-steel">Reviewers score each criterion from 0 to 100. The task score is the weighted average.</p>
        {rows.length === 0 ? <EmptyState title="No criteria yet">Peer and moderator tasks need at least one criterion before they can be published.</EmptyState> : (
          <ul className="space-y-2">{rows.map((r) => (
            <li key={r.id}><Card className="p-4 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-bold">{r.label}</p><Badge>{Math.round((Number(r.weight) / total) * 100)}% of score</Badge></div>
              {r.description ? <p className="mt-1 text-sm text-steel">{r.description}</p> : null}
              <div className="mt-2 flex gap-4 text-sm"><Link href={`${base}/rubric?edit=${r.id}`} className="inline-flex min-h-11 items-center font-bold underline">Edit</Link>
                <form action={deleteRubricCriterion.bind(null, tid, r.id)}><button type="submit" className="min-h-11 font-bold text-danger underline">Delete</button></form></div>
            </Card></li>))}</ul>
        )}
      </section>
      <section aria-labelledby="rf-h">
        <h2 id="rf-h" className="mb-3 font-display text-lg font-extrabold">{cur ? "Edit criterion" : "Add a criterion"}</h2>
        <Card>
          <ActionForm key={cur?.id ?? "new"} action={saveRubricCriterion.bind(null, base, tid, cur?.id ?? null)} submitLabel={cur ? "Save criterion" : "Add criterion"}>
            <FormInput name="label" label="Label" required defaultValue={cur?.label} hint='e.g. "Code quality"' />
            <FormTextarea name="description" label="What reviewers look for" defaultValue={cur?.description} />
            <FormInput name="weight" label="Weight" type="number" step="0.1" min="0.1" required defaultValue={String(cur?.weight ?? 1)} />
          </ActionForm>
          {cur ? <Link href={`${base}/rubric`} className="mt-3 inline-flex min-h-11 items-center text-sm font-bold underline">Cancel editing</Link> : null}
        </Card>
      </section>
    </div>
  );
}
