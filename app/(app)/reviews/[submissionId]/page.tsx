import { getSupabase } from "@/lib/supabase";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { JudgementPanel } from "@/shared/src/student/judgement-panel";
import { RubricReviewForm } from "@/shared/src/student/review-form";
import { commitUrl, formatScore, shortSha, statusLabel } from "@/shared/src/student/scores.ts";
import { Alert, Badge, Card, PageHeader } from "@/shared/src/ui";
import { ActionForm, FormInput, FormTextarea } from "@/shared/src/ui/action-form";
import { Markdown } from "@/shared/src/ui/markdown";
import { formatInTimeZone } from "@/shared/src/time.ts";
import { requireProfile } from "@/lib/auth";
import { claimSubmission, invalidateSubmission, overrideGrade, releaseClaim, setStudentSuspension, submitModeratorReview, submitSpotCheck } from "@/lib/review-actions";
import { staffErrorMessage } from "@/lib/review-errors";
import { availableActions } from "@/lib/review-queue";
import { getReviewDetail } from "@/lib/reviews";

export const metadata = { title: "Review" };
export const dynamic = "force-dynamic";

export default async function ReviewDetailPage({ params, searchParams }: { params: Promise<{ submissionId: string }>; searchParams: Promise<{ claimed?: string; error?: string }> }) {
  const me = await requireProfile();
  const sid = z.uuid().safeParse((await params).submissionId);
  if (!sid.success) notFound();
  const sp = await searchParams;
  // Not found, not assigned and malformed all look the same: staff never learn that another cohort's submission exists.
  const d = await getReviewDetail(sid.data, me.id);
  if (!d) notFound();
  const tz = me.timezone ?? "UTC";
  const s = d.submission;
  const current = await (await getSupabase()).from("task_scores").select("current_submission_id,final_score")
    .eq("student_id",s.student_id).eq("cohort_project_id",s.cohort_project_id).eq("task_id",s.task_id).maybeSingle();
  const a = availableActions(d.state, me.id, new Date());
  const isSpot = d.state.judgedByKind === "PEER";

  return (
    <>
      <Link href="/reviews" className="text-sm font-bold underline">&larr; Back to the queue</Link>
      <PageHeader title={d.task.title} description={`${d.student.name} · ${d.projectTitle} · ${d.courseName} · ${d.cohortName}`} />
      {sp.claimed ? <Alert tone="success" className="mb-4">Claimed. You have 15 minutes to submit your review before the item goes back to the queue.</Alert> : null}
      {sp.error ? <Alert tone="danger" className="mb-4">{staffErrorMessage(sp.error)}</Alert> : null}

      <div className="space-y-6">
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={s.status === "REVIEWED" || s.status === "COMPLETED" ? "success" : s.status === "CANCELLED" ? "neutral" : "info"}>{statusLabel(s.status, d.task.judgingMode)}</Badge>
            <span className="text-sm text-steel">{d.task.judgingMode === "PEER" ? "Peer-judged" : d.task.judgingMode === "MODERATOR" ? "Moderator-judged" : "Arbiter-judged"} · attempt {s.attempt_no}</span>
          </div>
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[9rem_1fr]">
            <dt className="font-bold">Current grade</dt>
            <dd>{current.error?"Unavailable":current.data?`${current.data.final_score} / 100 · ${current.data.current_submission_id===s.id?"this submission":"another submission"}`:"No graded work yet"}</dd>
            <dt className="font-bold">Commit</dt>
            <dd><a className="font-mono underline" href={commitUrl(s.repo_url, s.commit_sha)} target="_blank" rel="noopener noreferrer">{shortSha(s.commit_sha)}<span className="sr-only"> (opens on GitHub in a new tab)</span></a> by {s.github_username}</dd>
            <dt className="font-bold">Queued</dt><dd>{formatInTimeZone(s.queued_at, tz, { withDate: true })}</dd>
            {s.final_score !== null && s.raw_score !== null ? (<><dt className="font-bold">This submission</dt><dd>{formatScore(s.final_score)} / 100 (raw {formatScore(s.raw_score)}{s.phase ? `, phase ${s.phase}` : ""})</dd></>) : null}
          </dl>
        </Card>

        {d.task.descriptionMarkdown.trim() ? (
          <details className="rounded-ui border border-line bg-white px-4 py-3"><summary className="cursor-pointer font-bold">Task description</summary><div className="mt-3"><Markdown>{d.task.descriptionMarkdown}</Markdown></div></details>
        ) : null}

        {/* Claim, release and the moderator's own review (spec 10.1, 10.3) */}
        {a.lockedByOther ? <Alert tone="warning">{d.claimedByName ?? "Another moderator"} has claimed this item. The lock ends {s.claim_expires_at ? formatInTimeZone(s.claim_expires_at, tz, { withDate: true }) : "soon"}.</Alert> : null}
        {a.canClaim ? (
          <Card className="space-y-3">
            <h2 className="font-display text-lg font-extrabold">Review this submission</h2>
            <p className="text-sm text-steel">Claim it first so two moderators don&rsquo;t score the same work. The claim lasts 15 minutes.</p>
            <form action={claimSubmission.bind(null, s.id)}><button type="submit" className="rounded-ui bg-ink px-4 py-2 font-bold text-white">Claim for review</button></form>
          </Card>
        ) : null}
        {a.canReview ? (
          <section aria-labelledby="rubric-h" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="rubric-h" className="font-display text-xl font-extrabold">Score against the rubric</h2>
              <form action={releaseClaim.bind(null, s.id)}><button type="submit" className="text-sm font-bold underline">Release back to the queue</button></form>
            </div>
            <p className="text-sm text-steel">The first final review sets the score. Your name is shown to the student.</p>
            <RubricReviewForm hiddenFields={{ submissionId: s.id }} criteria={d.criteria} action={submitModeratorReview} minComment={0} commentHelp="Optional. What worked and what to improve." submitLabel="Submit review" />
          </section>
        ) : null}

        {/* Spot check of a sampled peer review (spec 9.3) */}
        {a.canSpotCheck ? (
          <section aria-labelledby="spot-h" className="space-y-3">
            <h2 id="spot-h" className="font-display text-xl font-extrabold">Spot check this peer review</h2>
            <p className="text-sm text-steel">Rate the work yourself. This never changes the grade; a gap of more than 25 points from the peer is recorded for moderators. Use Override below to change a grade.</p>
            <RubricReviewForm hiddenFields={{ submissionId: s.id }} criteria={d.criteria} action={submitSpotCheck} minComment={0} commentHelp="Optional. Why you rated it this way." submitLabel="Record spot check" />
          </section>
        ) : isSpot && d.state.spotCheck && d.state.spotCheckedByMe ? <Alert tone="info">You have already spot checked this review.</Alert> : null}

        <JudgementPanel judgement={d.judgement} timeZone={tz} />

        {a.canOverride ? (
          <Card className="space-y-3">
            <h2 className="font-display text-lg font-extrabold">Override the grade</h2>
            <p className="text-sm text-steel">Changes the raw score (currently {s.raw_score !== null ? formatScore(s.raw_score) : "none"}). The phase multiplier still applies. The student sees &ldquo;Adjusted by a moderator&rdquo; with your reason, and it is written to the audit log.</p>
            <ActionForm action={overrideGrade} submitLabel="Override grade" pendingLabel="Saving…">
              <input type="hidden" name="submissionId" value={s.id} />
              <FormInput name="newRaw" label="New raw score (0 to 100)" type="number" min={0} max={100} step="0.01" required />
              <FormTextarea name="reason" label="Reason (shown to the student)" required rows={3} />
            </ActionForm>
          </Card>
        ) : null}

        {a.canInvalidate ? (
          <Card className="space-y-3">
            <h2 className="font-display text-lg font-extrabold">Invalidate this submission</h2>
            <p className="text-sm text-steel">Use this for work that should not count, such as a biased peer review. Invalidating the current submission restores the preceding valid grade, if any. The review link closes and the student can submit again.</p>
            <ActionForm action={invalidateSubmission} submitLabel="Invalidate submission" pendingLabel="Saving…">
              <input type="hidden" name="submissionId" value={s.id} />
              <FormTextarea name="reason" label="Reason (shown to the student)" required rows={3} />
            </ActionForm>
          </Card>
        ) : null}

        <Card className="space-y-3">
          <h2 className="font-display text-lg font-extrabold">{d.student.name}</h2>
          {d.student.status === "SUSPENDED" ? (
            <>
              <Alert tone="warning">Suspended{d.student.suspensionReason ? `: ${d.student.suspensionReason}` : ""}.</Alert>
              <ActionForm action={setStudentSuspension} submitLabel="Reinstate student" pendingLabel="Saving…">
                <input type="hidden" name="studentId" value={d.student.id} /><input type="hidden" name="submissionId" value={s.id} /><input type="hidden" name="suspend" value="false" />
              </ActionForm>
            </>
          ) : (
            <ActionForm action={setStudentSuspension} submitLabel="Suspend student" pendingLabel="Saving…">
              <input type="hidden" name="studentId" value={d.student.id} /><input type="hidden" name="submissionId" value={s.id} /><input type="hidden" name="suspend" value="true" />
              <FormTextarea name="reason" label="Reason (shown to the student)" required rows={2} hint="A suspended student cannot submit work. They are notified." />
            </ActionForm>
          )}
        </Card>
      </div>
    </>
  );
}
