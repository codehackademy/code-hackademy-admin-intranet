import Link from "next/link";
import { Badge, Card, EmptyState } from "@/shared/src/ui";
import { ActionForm, FormCheckbox, FormInput, FormSelect } from "@/shared/src/ui/action-form";
import { SCOPE_LABELS, type Scope } from "@/shared/src/constants.ts";
import { addHoliday, deleteHoliday } from "@/lib/content-actions";
import { getSupabase } from "@/lib/supabase";

type Mode = "course" | "cohort" | "global";
type Row = { id: string; date: string; label: string; cohort_id: string | null; cohort_course_id: string | null };

const scopeOf = (h: Row): Scope => (h.cohort_course_id ? "COURSE" : h.cohort_id ? "COHORT" : "GLOBAL");
const OWN: Record<Mode, Scope> = { course: "COURSE", cohort: "COHORT", global: "GLOBAL" };

/**
 * Holidays at the right level of the hierarchy:
 * a course page manages that course's own holidays, a cohort page the holidays shared by all its courses,
 * and the global page public holidays for everyone. Each page lists what applies to it but only edits its own level.
 */
export async function HolidaysManager({ mode, cohortId, ccId }: { mode: Mode; cohortId?: string; ccId?: string }) {
  const sb = await getSupabase();
  let q = sb.from("holidays").select("id, date, label, cohort_id, cohort_course_id").order("date");
  if (mode === "course") q = q.or(`and(cohort_id.is.null,cohort_course_id.is.null),and(cohort_id.eq.${cohortId},cohort_course_id.is.null),cohort_course_id.eq.${ccId}`);
  else if (mode === "cohort") q = q.or(`and(cohort_id.is.null,cohort_course_id.is.null),and(cohort_id.eq.${cohortId},cohort_course_id.is.null)`);
  else q = q.is("cohort_id", null).is("cohort_course_id", null);
  const { data } = await q;
  const rows = (data ?? []) as Row[];
  const options = (mode === "course" ? ["COURSE", "COHORT", "GLOBAL"] : mode === "cohort" ? ["COHORT", "GLOBAL"] : ["GLOBAL"]) as Scope[];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <section aria-labelledby="h-h" className="space-y-3">
        <h2 id="h-h" className="font-display text-lg font-extrabold">Holidays that apply ({rows.length})</h2>
        {!rows.length ? <EmptyState title="No holidays yet">Holidays are skipped when projects are scheduled.</EmptyState> : (
          <ul className="space-y-2">{rows.map((h) => {
            const scope = scopeOf(h);
            const own = scope === OWN[mode];
            return (
              <li key={h.id}><Card className="flex items-center justify-between gap-3 p-4 sm:p-4">
                <div><p className="font-bold">{h.label}</p><p className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-xs text-steel">{h.date}<Badge tone={scope === "COURSE" ? "brand" : scope === "COHORT" ? "info" : "neutral"}>{SCOPE_LABELS[scope]}</Badge></p></div>
                {own ? <form action={deleteHoliday.bind(null, h.id)}><button type="submit" aria-label={`Remove ${h.label}`} className="min-h-11 text-sm font-bold text-danger underline">Remove</button></form>
                  : <span className="max-w-32 text-right text-xs text-steel">{scope === "GLOBAL" ? <Link href="/holidays" className="underline">Managed in Holidays</Link> : "Managed on the cohort's Shared calendar"}</span>}
              </Card></li>
            );
          })}</ul>
        )}
        <p className="text-sm text-steel">Removing a holiday doesn&rsquo;t move projects back. Use Schedule &rarr; Re-run schedule if you want that.</p>
      </section>
      <section aria-labelledby="h-a"><h2 id="h-a" className="mb-3 font-display text-lg font-extrabold">Add a holiday</h2>
        <Card><ActionForm action={addHoliday.bind(null, cohortId ?? null, ccId ?? null)} submitLabel="Add holiday" pendingLabel="Adding…" resetOnSuccess>
          <FormInput name="date" label="Date" type="date" required />
          <FormInput name="label" label="Label" required hint='e.g. "Independence Day"' />
          {options.length > 1 ? <FormSelect name="scope" label="Applies to" required defaultValue={options[0]} placeholder="Choose" options={options.map((o) => ({ value: o, label: SCOPE_LABELS[o] }))} /> : <input type="hidden" name="scope" value={options[0]} />}
          <FormCheckbox name="shift">Shift later projects: move every following project that isn&rsquo;t hand-edited to the next project day and recalculate its deadlines.</FormCheckbox>
        </ActionForm></Card>
      </section>
    </div>
  );
}
