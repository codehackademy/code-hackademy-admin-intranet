import Link from "next/link";
import { cn } from "@/shared/src/ui";

export type CalendarItem = { date: string; label: string; tone: "unlock" | "deadline" | "holiday" | "event" };
const TONE: Record<CalendarItem["tone"], string> = {
  unlock: "bg-orange text-ink", deadline: "bg-warning-soft text-warning", holiday: "bg-danger-soft text-danger", event: "bg-info-soft text-info",
};

/** Read-only month grid (Monday first). Dates are YYYY-MM-DD in the viewer's time zone. */
export function MonthCalendar({ month, items, basePath }: { month: string; items: CalendarItem[]; basePath: string }) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const shift = (d: number) => { const t = new Date(Date.UTC(y, m - 1 + d, 1)); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`; };
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const title = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  const byDate = new Map<string, CalendarItem[]>();
  for (const it of items) byDate.set(it.date, [...(byDate.get(it.date) ?? []), it]);

  return (
    <section aria-label={`Calendar for ${title}`}>
      <div className="mb-3 flex items-center justify-between">
        <Link href={`${basePath}?month=${shift(-1)}`} className="inline-flex min-h-11 items-center rounded-ui border-2 border-ink px-3 text-sm font-bold">Previous</Link>
        <h2 className="font-display text-lg font-extrabold">{title}</h2>
        <Link href={`${basePath}?month=${shift(1)}`} className="inline-flex min-h-11 items-center rounded-ui border-2 border-ink px-3 text-sm font-bold">Next</Link>
      </div>
      <div className="overflow-x-auto">
        <div role="grid" className="grid min-w-[46rem] grid-cols-7 gap-px rounded-card border border-line bg-line">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (<div key={d} role="columnheader" className="bg-paper px-2 py-2 text-xs font-bold text-steel">{d}</div>))}
          {cells.map((day, i) => {
            const key = day ? `${month}-${String(day).padStart(2, "0")}` : "";
            const list = day ? byDate.get(key) ?? [] : [];
            return (
              <div key={i} role="gridcell" className={cn("min-h-24 bg-white p-1.5", !day && "bg-paper/60", i % 7 >= 5 && "bg-paper/40")}>
                {day ? <p className="mb-1 text-xs font-bold text-steel">{day}</p> : null}
                <ul className="space-y-1">{list.map((it, j) => (<li key={j} className={cn("truncate rounded px-1.5 py-0.5 text-[0.7rem] font-semibold", TONE[it.tone])} title={it.label}>{it.label}</li>))}</ul>
              </div>
            );
          })}
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-3 text-xs">{(["unlock", "deadline", "holiday", "event"] as const).map((t) => (<li key={t} className="flex items-center gap-1.5"><span className={cn("size-3 rounded", TONE[t])} />{{ unlock: "Project unlock", deadline: "Phase deadline", holiday: "Holiday", event: "Event" }[t]}</li>))}</ul>
    </section>
  );
}
