import { Card, EmptyState, PageHeader } from "@/shared/src/ui";
import { ActionForm, FormInput, FormSelect } from "@/shared/src/ui/action-form";
import { formatInTimeZone, utcToZonedLocal } from "@/shared/src/time.ts";
import { requireProfile } from "@/lib/auth";
import { addClassLink, removeClassLink, updateClassLink } from "@/lib/class-link-actions";
import { getClassLinkRows, getTargetOptions } from "@/lib/class-links";

export const metadata = { title: "Class links" };
export const dynamic = "force-dynamic";

export default async function ClassLinksPage() {
  const me = await requireProfile();
  const tz = me.timezone ?? "UTC";
  const [options, links] = await Promise.all([getTargetOptions(), getClassLinkRows()]);
  return (
    <>
      <PageHeader title="Class links" description="Attach a link to a class session on a project or one of its tasks. Students see it on the project page, and in their calendar when it has a date and time." />
      <div className="space-y-8">
        <Card className="space-y-3">
          <h2 className="font-display text-lg font-extrabold">Add a class link</h2>
          {options.length === 0 ? (
            <p className="text-sm text-steel">There are no projects in your cohort courses yet.</p>
          ) : (
            <ActionForm action={addClassLink} submitLabel="Add class link" pendingLabel="Adding…" resetOnSuccess>
              <FormSelect name="target" label="Project or task" required options={options} placeholder="Choose a project or task" />
              <FormInput name="url" label="Link (https://…)" type="url" required placeholder="https://meet.example.com/…" />
              <FormInput name="title" label="Title (optional)" maxLength={160} />
              <FormInput name="startsAt" label={`Date and time (optional, ${tz})`} type="datetime-local" hint="Leave blank for a link with no set time. With a time, it also appears in students' calendars." />
            </ActionForm>
          )}
        </Card>

        <section aria-labelledby="existing-h" className="space-y-3">
          <h2 id="existing-h" className="font-display text-xl font-extrabold">Existing class links</h2>
          {links.length === 0 ? (
            <EmptyState title="No class links yet">Links you add appear here.</EmptyState>
          ) : (
            <Card className="p-0 sm:p-0">
              <ul className="divide-y divide-line">
                {links.map((l) => (
                  <li key={l.id} className="space-y-2 px-5 py-4">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <div className="min-w-0 flex-1">
                        <p className="font-bold">{l.title || "Class session"} <span className="font-normal text-steel">· {l.taskTitle ? `${l.projectTitle} › ${l.taskTitle}` : `${l.projectTitle} (whole project)`}</span></p>
                        <p className="text-sm text-steel">{l.where} · {l.startsAt ? formatInTimeZone(l.startsAt, tz, { withDate: true }) : "No set time"} · <a href={l.url} target="_blank" rel="noopener noreferrer" className="underline">{l.url}<span className="sr-only"> (opens in a new tab)</span></a></p>
                      </div>
                      <form action={removeClassLink.bind(null, l.id)}><button type="submit" className="text-sm font-bold text-danger underline">Remove<span className="sr-only"> {l.title || "class link"}</span></button></form>
                    </div>
                    <details>
                      <summary className="cursor-pointer text-sm font-bold">Edit</summary>
                      <div className="mt-3">
                        <ActionForm action={updateClassLink} submitLabel="Save changes" pendingLabel="Saving…">
                          <input type="hidden" name="id" value={l.id} />
                          <FormInput name="url" label="Link" type="url" required defaultValue={l.url} />
                          <FormInput name="title" label="Title" maxLength={160} defaultValue={l.title} />
                          <FormInput name="startsAt" label={`Date and time (${tz})`} type="datetime-local" defaultValue={l.startsAt ? utcToZonedLocal(l.startsAt, tz) : ""} />
                        </ActionForm>
                      </div>
                    </details>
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
