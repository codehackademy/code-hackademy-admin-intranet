import { Badge, Card, EmptyState } from "@/shared/src/ui";
import { ActionForm, FormInput, FormSelect, FormTextarea } from "@/shared/src/ui/action-form";
import { EVENT_TYPES } from "@/shared/src/constants.ts";
import { formatInTimeZone } from "@/shared/src/time.ts";
import { createEvent, deleteEvent } from "@/lib/content-actions";
import { getSupabase } from "@/lib/supabase";

/**
 * Events at the right level: a course page manages that course's events (and shows the cohort-wide ones that also apply);
 * the cohort's Shared calendar manages events for every course in the cohort.
 */
export async function EventsManager({ mode, cohortId, ccId, tz }: { mode: "course" | "cohort"; cohortId: string; ccId?: string; tz: string }) {
  const sb = await getSupabase();
  let q = sb.from("calendar_events").select("id, title, event_type, starts_at, ends_at, location_or_link, cohort_course_id").eq("cohort_id", cohortId).order("starts_at");
  q = mode === "course" ? q.or(`cohort_course_id.is.null,cohort_course_id.eq.${ccId}`) : q.is("cohort_course_id", null);
  const { data: events } = await q;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <section aria-labelledby="e-h" className="space-y-3">
        <h2 id="e-h" className="font-display text-lg font-extrabold">Events ({events?.length ?? 0})</h2>
        {!events?.length ? <EmptyState title="No events yet">Add the first class, workshop or meetup.</EmptyState> : (
          <ul className="space-y-2">{events.map((e) => {
            const own = mode === "course" ? e.cohort_course_id === ccId : !e.cohort_course_id;
            return (
              <li key={e.id}><Card className="p-4 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-bold">{e.title}</p><div className="flex gap-2"><Badge tone="info">{e.event_type}</Badge><Badge tone={e.cohort_course_id ? "brand" : "neutral"}>{e.cohort_course_id ? "This course" : "Every course in the cohort"}</Badge></div></div>
                <p className="mt-1 text-sm text-steel"><time dateTime={e.starts_at}>{formatInTimeZone(e.starts_at, tz, { withDate: true })}</time> to {formatInTimeZone(e.ends_at, tz)}</p>
                {e.location_or_link ? <p className="mt-1 break-all font-mono text-xs">{e.location_or_link}</p> : null}
                {own ? <form action={deleteEvent.bind(null, e.id)}><button type="submit" aria-label={`Delete ${e.title}`} className="mt-1 min-h-11 text-sm font-bold text-danger underline">Delete</button></form> : <p className="mt-1 text-xs text-steel">Managed on the cohort&rsquo;s Shared calendar.</p>}
              </Card></li>
            );
          })}</ul>
        )}
      </section>
      <section aria-labelledby="e-a"><h2 id="e-a" className="mb-3 font-display text-lg font-extrabold">Add an event</h2>
        <Card><ActionForm action={createEvent.bind(null, cohortId, ccId ?? null)} submitLabel="Add event" resetOnSuccess>
          <FormInput name="title" label="Title" required />
          <FormSelect name="eventType" label="Type" required defaultValue="CLASS" options={EVENT_TYPES.map((t) => ({ value: t, label: t.replace("_", " ").toLowerCase() }))} />
          {mode === "course" ? <FormSelect name="scope" label="Audience" required defaultValue="COURSE" placeholder="Choose" options={[{ value: "COURSE", label: "This course only" }, { value: "COHORT", label: "Every course in this cohort" }]} /> : <input type="hidden" name="scope" value="COHORT" />}
          <div className="grid gap-5 sm:grid-cols-2"><FormInput name="startsAt" label="Starts" type="datetime-local" required /><FormInput name="endsAt" label="Ends" type="datetime-local" required /></div>
          <FormInput name="locationOrLink" label="Location or link" />
          <FormTextarea name="description" label="Description" />
        </ActionForm></Card>
      </section>
    </div>
  );
}
