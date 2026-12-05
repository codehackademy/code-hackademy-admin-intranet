import { CheckCircle2, CircleAlert } from "lucide-react";
import { Badge, Button, Card } from "@/shared/src/ui";

export type Problem = { code: string; message: string };

/** Shows the publish checks for an item and the Publish button. The button only works when every check passes (and the database re-checks). */
export function ProblemsPanel({ noun, status, problems, action, publishedLabel = "PUBLISHED" }: {
  noun: string; status: string; problems: Problem[]; action: () => Promise<void>; publishedLabel?: string;
}) {
  const live = status === publishedLabel;
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">Publish {noun}</h2>
        <Badge tone={live ? "success" : "neutral"}>{status}</Badge>
      </div>
      {live ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-success"><CheckCircle2 aria-hidden className="size-4" /> Live. Edits to published content apply everywhere it is used.</p>
      ) : problems.length === 0 ? (
        <>
          <p className="mt-3 flex items-center gap-2 text-sm text-success"><CheckCircle2 aria-hidden className="size-4" /> All publish checks pass.</p>
          <form action={action} className="mt-4"><Button type="submit">Publish {noun}</Button></form>
        </>
      ) : (
        <>
          <ul className="mt-3 space-y-2">
            {problems.map((p) => (<li key={p.code} className="flex items-start gap-2 text-sm"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" /><span>{p.message}</span></li>))}
          </ul>
          <Button aria-disabled="true" className="mt-4" variant="outline">Resolve {problems.length} {problems.length === 1 ? "issue" : "issues"} to publish</Button>
        </>
      )}
    </Card>
  );
}
