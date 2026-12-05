import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { Alert, cn } from "@/shared/src/ui";
import { requireAdmin } from "@/lib/guards";
import { buildProjectPreview } from "@/lib/preview-model";
import { adminTz } from "@/lib/tz";

export const metadata = { title: "Preview as student" };

const DEVICES = { desktop: { label: "Desktop", width: "100%" }, tablet: { label: "Tablet", width: "820px" }, mobile: { label: "Phone", width: "390px" } } as const;

export default async function PreviewProject({ params, searchParams }: { params: Promise<{ id: string; pid: string }>; searchParams: Promise<{ device?: string; cc?: string }> }) {
  const me = await requireAdmin();
  const { id, pid } = await params;
  const sp = await searchParams;
  const device = (sp.device && sp.device in DEVICES ? sp.device : "desktop") as keyof typeof DEVICES;
  const preview = await buildProjectPreview(pid, sp.cc, adminTz(me));
  if (!preview) notFound();
  const { model, schedules, taskStats, chosenCcId } = preview;
  const q = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { device, cc: chosenCcId ?? undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    return `?${p.toString()}`;
  };
  const base = `/courses/${id}/projects/${pid}`;
  const frameSrc = `/preview/projects/${pid}${chosenCcId ? `?cc=${chosenCcId}` : ""}`;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={base} className="text-sm font-bold underline">Back to project</Link>
          <h2 className="mt-1 font-display text-2xl font-black">Preview as student</h2>
          <p className="text-sm text-steel">This is the page students see, built from the same component. Submitting is not available in a preview.</p>
        </div>
        <a href={frameSrc} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-ui border-2 border-ink px-4 text-sm font-bold hover:bg-orange-soft"><ExternalLink aria-hidden className="size-4" /> Open in a new tab<span className="sr-only"> (opens in a new tab)</span></a>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card border border-line bg-white p-3">
        <div role="group" aria-label="Device width" className="flex gap-1 rounded-ui border border-line p-1">
          {(Object.keys(DEVICES) as (keyof typeof DEVICES)[]).map((d) => (
            <Link key={d} href={q({ device: d })} aria-current={device === d ? "true" : undefined} className={cn("inline-flex min-h-10 items-center rounded-ui px-4 text-sm font-bold", device === d ? "bg-ink text-white" : "hover:bg-ink/5")}>{DEVICES[d].label}</Link>
          ))}
        </div>
        {schedules.length > 1 ? (
          <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-steel">Dates from:</span>
            {schedules.map((s) => (<Link key={s.ccId} href={q({ cc: s.ccId })} aria-current={s.ccId === chosenCcId ? "true" : undefined} className={cn("inline-flex min-h-10 items-center rounded-full border-2 border-ink px-3 font-bold", s.ccId === chosenCcId ? "bg-orange" : "bg-white")}>{s.label}</Link>))}
          </div>
        ) : null}
      </div>

      {taskStats.published < taskStats.total ? <Alert tone="warning">{taskStats.published} of {taskStats.total} tasks are published. Draft tasks are included in this preview so you can review them, but students only see published tasks.</Alert> : null}
      {!model.schedule ? <Alert tone="info">No cohort has scheduled this project yet, so the deadlines panel is empty.</Alert> : null}

      <div className="rounded-card border-2 border-ink bg-paper p-2 sm:p-3">
        <div className="mx-auto transition-[width]" style={{ width: DEVICES[device].width, maxWidth: "100%" }}>
          <iframe title={`Student view of ${model.project.title}`} src={frameSrc} className="h-[75vh] w-full rounded-ui border border-line bg-white" />
        </div>
      </div>
    </div>
  );
}
