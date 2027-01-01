export const MAX_ROWS = 100;
export const MAX_BYTES = 64 * 1024;
export type InviteRow = { line: number; name: string; email: string; problem: string };
export type Outcome = "Sent" | "Existing account" | "Check account" | "Invalid" | "Paused";

// One physical line per student. Support quoted commas and escaped double
// quotes. Reject broken quoting instead of shifting addresses between records.
function fields(line: string) {
  const values: string[] = [];
  let pos = 0;
  while (true) {
    let value = "";
    if (line[pos] === '"') {
      pos++;
      for (;;) {
        if (pos === line.length) return null;
        const c = line[pos++];
        if (c !== '"') { value += c; continue; }
        if (line[pos] !== '"') break;
        value += '"';
        pos++;
      }
      if (pos < line.length && line[pos] !== ",") return null;
    } else {
      while (pos < line.length && line[pos] !== ",") {
        if (line[pos] === '"') return null;
        value += line[pos++];
      }
    }
    values.push(value.trim());
    if (pos === line.length) return values;
    if (values.length >= 2) return null;
    pos++;
  }
}

export function parseInvites(csv: string, valid: (name: string, email: string) => boolean): InviteRow[] {
  if (new TextEncoder().encode(csv).length > MAX_BYTES) throw Error("Choose a CSV under 64 KiB.");
  const lines = csv.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  const header = fields(lines[0]);
  if (header?.length !== 2 || header[0].toLowerCase() !== "name" || header[1].toLowerCase() !== "email")
    throw Error("Use exactly two columns in this order, name and email. Download the sample CSV.");
  const seen = new Map<string, number>();
  const rows: InviteRow[] = [];
  for (const [index, line] of lines.entries()) {
    if (!index || !line.trim()) continue;
    if (rows.length >= MAX_ROWS) throw Error("Split the file into batches of up to 100 students.");
    const pair = fields(line);
    if (!pair || pair.length !== 2) throw Error("Check the quotes and column count on line " + (index + 1) + ".");
    const [name, address] = pair;
    const email = address.toLowerCase();
    const problem = /@example\.(com|org|net)$/.test(email) ? "Replace example email"
      : valid(name, email) ? "" : "Check name or email";
    rows.push({line:index + 1, name, email, problem});
    seen.set(email, (seen.get(email) ?? 0) + 1);
  }
  if (!rows.length) throw Error("Add at least one student below the header.");
  for (const row of rows) {
    if (row.email && (seen.get(row.email) ?? 0) > 1) row.problem = "Duplicate email";
  }
  return rows;
}

export async function sendBatch(rows: InviteRow[], send: (row: InviteRow) => Promise<Outcome>,
  record: (line: number, status: Outcome) => void, stopped: () => boolean) {
  for (const row of rows) {
    if (stopped()) break;
    if (row.problem) continue;
    let status: Outcome;
    try { status = await send(row); } catch { status = "Check account"; }
    record(row.line, status);
    // A timeout may occur after delivery. Don't replay or flood a limited provider.
    if (status === "Check account" || status === "Paused") break;
  }
}
