/** "24 November 2026" in the given IANA time zone. */
export function formatLongDate(d: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone }).format(d);
}
