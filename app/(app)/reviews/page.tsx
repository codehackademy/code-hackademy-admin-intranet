import Link from "next/link";
import { Badge, Card, EmptyState, PageHeader } from "@/shared/src/ui";
import { Alert } from "@/shared/src/ui";
import { formatInTimeZone } from "@/shared/src/time.ts";
import { requireProfile } from "@/lib/auth";
import { filterQueue, type QueueFilter } from "@/lib/review-queue";
import { getReviewQueue } from "@/lib/reviews";

export const metadata = { title: "Pending reviews" };
export const dynamic = "force-dynamic";

const NOTICE: Record<string, string> = {
  reviewed: "Review submitted. The student has been told.",
  spotcheck: "Spot check recorded.",
  released: "You released the item back to the queue.",
};

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string; state?: string; done?: string }> }) {
  const me = await requireProfile();
  const sp = await searchParams;
  const all = await getReviewQueue(me.id);
  const filter: QueueFilter = {
    q: sp.q,
    kind: sp.kind === "MODERATOR_TASK" || sp.kind === "SPOT_CHECK" ? sp.kind : "",
    state: sp.state === "waiting" || sp.state === "claimed" ? sp.state : "",
  };
  const items = filterQueue(all, filter);
  const tz = me.timezone ?? "UTC";
  return (
    <>
      <PageHeader title="Pending reviews" description="Moderator-judged tasks and sampled peer reviews in the cohort courses you are assigned to, oldest first." />
      {sp.done && NOTICE[sp.done] ? <Alert tone="success" className="mb-4">{NOTICE[sp.done]}</Alert> : null}

      <form method="get" className="mb-5 flex flex-wrap items-end gap-3" role="search">
        <label className="text-sm font-bold">Search
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Student, task, project or cohort" className="mt-1 block w-64 rounded-ui border-2 border-line px-3 py-2 font-normal" />
        </label>
        <label className="text-sm font-bold">Type
          <select name="kind" defaultValue={filter.kind ?? ""} className="mt-1 block rounded-ui border-2 border-line px-3 py-2 font-normal">
            <option value="">All</option><option value="MODERATOR_TASK">Moderator tasks</option><option value="SPOT_CHECK">Spot checks</option>
          </select>
        </label>
        <label className="text-sm font-bold">Status
          <select name="state" defaultValue={filter.state ?? ""} className="mt-1 block rounded-ui border-2 border-line px-3 py-2 font-normal">
            <option value="">All</option><option value="waiting">Waiting</option><option value="claimed">Claimed</option>
          </select>
        </label>
        <button type="submit" className="rounded-ui border-2 border-ink px-4 py-2 font-bold">Filter</button>
      </form>

      {items.length === 0 ? (
        <EmptyState title={all.length === 0 ? "Nothing is waiting for you" : "No matches"}>
          {all.length === 0 ? "New moderator tasks and sampled peer reviews appear here as students submit." : "Try a different search or clear the filters."}
        </EmptyState>
      ) : (
        <Card className="divide-y divide-line p-0 sm:p-0">
          <ul aria-label="Review queue">
            {items.map((i) => (
              <li key={`${i.kind}-${i.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{i.studentName} <span className="font-normal text-steel">· {i.taskTitle}</span></p>
                  <p className="text-sm text-steel">{i.projectTitle} · {i.courseName} · {i.cohortName} · queued {formatInTimeZone(i.queuedAt, tz, { withDate: true })}</p>
                </div>
                <Badge tone={i.kind === "SPOT_CHECK" ? "brand" : "info"}>{i.kind === "SPOT_CHECK" ? "Spot check" : "Moderator task"}</Badge>
                {i.heldByMe ? <Badge tone="success">Claimed by you</Badge> : i.lockedByOther ? <Badge tone="warning">Claimed by {i.claimedByName}</Badge> : <Badge>Waiting</Badge>}
                <Link href={`/reviews/${i.id}`} className="text-sm font-bold underline">Open<span className="sr-only"> {i.studentName}&rsquo;s {i.taskTitle}</span></Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
