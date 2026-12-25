import { Badge, Card, EmptyState, PageHeader } from "@/shared/src/ui";
import { ActionForm, FormTextarea } from "@/shared/src/ui/action-form";
import { formatInTimeZone } from "@/shared/src/time.ts";
import { requireProfile } from "@/lib/auth";
import { decideGithubRequest } from "@/lib/github-request-actions";
import { getGithubRequestLists } from "@/lib/github-requests";

export const metadata = { title: "GitHub username requests" };
export const dynamic = "force-dynamic";

export default async function GithubRequestsPage() {
  const me = await requireProfile();
  const tz = me.timezone ?? "UTC";
  const { pending, decided } = await getGithubRequestLists();
  return (
    <>
      <PageHeader title="GitHub username requests" description="Students cannot edit their GitHub username. Check that the new account is theirs before you approve." />
      <div className="space-y-8">
        <section aria-labelledby="pending-h" className="space-y-3">
          <h2 id="pending-h" className="font-display text-xl font-extrabold">Waiting for you ({pending.length})</h2>
          {pending.length === 0 ? (
            <EmptyState title="No requests waiting">Requests from your students appear here.</EmptyState>
          ) : (
            <ul className="space-y-4">
              {pending.map((r) => (
                <li key={r.id}>
                  <Card className="space-y-4">
                    <div>
                      <p className="font-bold">{r.studentName}</p>
                      <p className="text-sm">
                        <span className="font-mono">{r.oldUsername ?? "none"}</span> &rarr; <span className="font-mono font-bold">{r.newUsername}</span>{" "}
                        {r.profileUrl ? <a href={r.profileUrl} target="_blank" rel="noopener noreferrer" className="underline">View on GitHub<span className="sr-only"> (opens in a new tab)</span></a> : null}
                      </p>
                      <p className="text-xs text-steel">Asked {formatInTimeZone(r.requestedAt, tz, { withDate: true })}. This has not been checked against GitHub automatically.</p>
                      {r.reason ? <p className="mt-2 rounded-ui bg-ink/5 p-3 text-sm">{r.reason}</p> : null}
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <ActionForm action={decideGithubRequest} submitLabel="Approve" pendingLabel="Approving…">
                        <input type="hidden" name="id" value={r.id} /><input type="hidden" name="approve" value="true" />
                        <FormTextarea name="note" label="Note to the student (optional)" rows={2} maxLength={500} />
                      </ActionForm>
                      <ActionForm action={decideGithubRequest} submitLabel="Decline" pendingLabel="Declining…">
                        <input type="hidden" name="id" value={r.id} /><input type="hidden" name="approve" value="false" />
                        <FormTextarea name="note" label="Why it is declined (shown to the student)" required rows={2} maxLength={500} />
                      </ActionForm>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="decided-h" className="space-y-3">
          <h2 id="decided-h" className="font-display text-xl font-extrabold">Recently decided</h2>
          {decided.length === 0 ? (
            <p className="text-sm text-steel">Nothing decided yet.</p>
          ) : (
            <Card className="p-0 sm:p-0">
              <ul className="divide-y divide-line">
                {decided.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{r.studentName} <span className="font-mono font-normal text-steel">{r.oldUsername ?? "none"} &rarr; {r.newUsername}</span></p>
                      <p className="text-xs text-steel">{r.deciderName ?? "A moderator"} · {r.decidedAt ? formatInTimeZone(r.decidedAt, tz, { withDate: true }) : ""}{r.decisionNote ? ` · ${r.decisionNote}` : ""}</p>
                    </div>
                    <Badge tone={r.status === "APPROVED" ? "success" : "warning"}>{r.status === "APPROVED" ? "Approved" : "Declined"}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      </div>
    </>
  );
}
