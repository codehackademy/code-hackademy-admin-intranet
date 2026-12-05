import { Alert, Badge, Card } from "@/shared/src/ui";
import { ActionForm, FormTextarea } from "@/shared/src/ui/action-form";
import { getSupabase } from "@/lib/supabase";
import { saveReferenceSolution } from "@/lib/content-actions";

export const metadata = { title: "Reference solution" };

export default async function Reference({ params }: { params: Promise<{ tid: string }> }) {
  const { tid } = await params;
  const { data } = await (await getSupabase()).from("task_reference_solutions").select("files, validated_score, validated_at").eq("task_id", tid).maybeSingle();
  return (
    <div className="max-w-3xl space-y-5">
      <Alert tone="info">
        <p className="font-bold">Running the reference solution isn&rsquo;t available yet.</p>
        <p className="mt-1">It needs Arbiter and the isolated judging machine, which are connected in a later release. You can store the solution now. An Arbiter task can be published once the reference scores 100 against its own test cases.</p>
      </Alert>
      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="font-display text-lg font-extrabold">Reference solution</h2>
          <Badge tone={data?.validated_score === 100 ? "success" : "neutral"}>{data?.validated_score == null ? "Not validated" : `Validated: ${data.validated_score}/100`}</Badge>
        </div>
        <ActionForm action={saveReferenceSolution.bind(null, tid)} submitLabel="Save reference solution">
          <FormTextarea name="files" label="Files (JSON)" required className="[&_textarea]:min-h-64 [&_textarea]:font-mono" defaultValue={JSON.stringify(data?.files ?? {}, null, 2)} hint='A JSON object of file path to contents, e.g. {"src/add.js":"exports.add=(a,b)=>a+b"}. Editing it clears any earlier validation.' />
        </ActionForm>
      </Card>
    </div>
  );
}
