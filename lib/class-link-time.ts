import { utcToZonedLocal, zonedLocalToUtc } from "@/shared/src/time.ts";

/**
 * An optional "YYYY-MM-DDTHH:mm" typed in the moderator's own time zone, as a UTC instant. Blank means no date.
 *
 * zonedLocalToUtc rolls impossible values over silently (month 13 becomes next January, 30 February becomes 2 March,
 * 25:00 becomes 01:00 the next day). A date picker cannot produce those, but a crafted request can, and a quietly different
 * date is worse than an error. So the result is converted back and must read exactly as typed; that also refuses a time
 * that does not exist because the clocks jump forward.
 */
export function parseStartsAt(raw: unknown, timeZone: string): { ok: true; iso: string | null } | { ok: false } {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (s === "") return { ok: true, iso: null };
  const d = zonedLocalToUtc(s, timeZone);
  if (!d || utcToZonedLocal(d.toISOString(), timeZone) !== s) return { ok: false };
  return { ok: true, iso: d.toISOString() };
}
