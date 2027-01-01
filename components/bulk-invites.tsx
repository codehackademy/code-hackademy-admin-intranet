"use client";

import { useRef, useState } from "react";
import { Button } from "@/shared/src/ui";
import { inviteUserSchema } from "@/shared/src/schemas/admin.ts";
import { inviteStudentRow } from "@/lib/bulk-invite-actions";
import { MAX_BYTES, parseInvites, sendBatch, type InviteRow, type Outcome } from "@/lib/invite-csv";

type Options = { value: string; label: string }[];
export function BulkInvites({ options }: { options: Options }) {
  const [target, setTarget] = useState("");
  const [rows, setRows] = useState<InviteRow[]>([]);
  const [results, setResults] = useState<Record<number, Outcome>>({});
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const lock = useRef(false);
  const stop = useRef(false);
  const file = useRef<HTMLInputElement>(null);
  const selected = options.find(o => o.value === target);
  const ready = rows.filter(r => !r.problem && !results[r.line]);
  const sent = rows.filter(r => results[r.line] === "Sent").length;
  const skipped = rows.filter(r => r.problem || results[r.line] === "Existing account").length;
  const interrupted = Object.values(results).some(s => s === "Paused" || s === "Check account");
  const started = Object.keys(results).length > 0;

  function clear() {
    setRows([]); setResults({}); setConfirmed(false); setError("");
    if (file.current) file.current.value = "";
  }

  async function preview(input?: File) {
    setRows([]); setResults({}); setConfirmed(false); setError("");
    if (!input || !target) return;
    setReading(true);
    try {
      if (input.size > MAX_BYTES) throw Error("The maximum CSV size is 64 KiB.");
      const csv = new TextDecoder("utf-8", {fatal:true}).decode(await input.arrayBuffer());
      const [cohortId, courseId] = target.split("|");
      setRows(parseInvites(csv,(name,email) => inviteUserSchema.safeParse({name,email,role:"STUDENT",cohortId,courseId}).success));
    } catch (e) {
      setError(e instanceof Error && !(e instanceof TypeError) ? e.message : "Cannot read the file. Save it as UTF-8 CSV.");
    } finally { setReading(false); }
  }

  async function run() {
    if (lock.current || !confirmed || !selected || !ready.length) return;
    lock.current = true;
    stop.current = false;
    setBusy(true);
    try {
      await sendBatch(ready, r => inviteStudentRow(r.name, r.email, target),
        (line,status) => setResults(previous => ({...previous,[line]:status})), () => stop.current);
    } finally { lock.current = false; setBusy(false); setConfirmed(false); }
  }

  return <section aria-labelledby="bulk-title" className="mt-8 max-w-4xl space-y-5 rounded-card border border-line bg-white p-6">
    <div>
      <h2 id="bulk-title" className="font-display text-xl font-extrabold">Invite students by CSV</h2>
      <p className="mt-1 text-sm text-steel">Choose one cohort and course for the whole file. Use UTF-8, one student per line, up to 100 students and 64 KiB. Replace both example addresses before sending.</p>
      <a href="/student-invitations.csv" download className="text-sm font-bold underline">Download sample CSV</a>
    </div>
    <label className="block text-sm font-bold">Cohort and course
      <select value={target} disabled={busy || reading || started}
        onChange={e => { clear(); setTarget(e.currentTarget.value); }}
        className="mt-2 block min-h-11 w-full rounded-ui border border-ink p-2 font-normal">
        <option value="">{options.length ? "Select a cohort and course" : "Add a course to a cohort first"}</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
    <label className="block text-sm font-bold">Student CSV
      <input type="file" ref={file} disabled={!target || busy || reading || started} accept=".csv,text/csv"
        className="mt-2 block w-full text-sm file:mr-3 file:rounded-ui file:bg-paper file:p-3"
        onChange={e => void preview(e.currentTarget.files?.[0])}/>
    </label>
    {error && <p role="alert" className="text-danger">{error}</p>}
    {rows.length > 0 && <>
      <p role="status" className="text-sm font-bold">{sent} sent · {ready.length} ready · {skipped} skipped · {rows.length - sent - ready.length - skipped} need attention</p>
      <div className="max-h-80 overflow-auto rounded-ui border border-line">
        <table className="w-full text-left text-sm"><thead className="sticky top-0 bg-paper">
          <tr>{["Line","Student","Email","Result"].map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">{rows.map(r =>
            <tr key={r.line}><td className="p-3">{r.line}</td><td className="p-3">{r.name}</td>
              <td className="p-3">{r.email}</td><td className="p-3 font-bold">{r.problem || results[r.line] || "Ready"}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="text-sm text-steel">Invalid rows and all copies of duplicate addresses are skipped. Existing accounts are checked during sending and keep their current enrolments. Keep this tab open until sending finishes.</p>
      {interrupted && <p role="alert" className="text-sm text-danger">Check marked accounts in Users and verify email limits before continuing. Only ready rows will be sent. Reimport any unresolved rows separately after checking delivery.</p>}
      {!busy && ready.length > 0 && <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={confirmed} onChange={e => setConfirmed(e.currentTarget.checked)}/>
        I reviewed the recipients and want to invite them as students to {selected?.label}.
      </label>}
      <div className="flex flex-wrap gap-3">
        {busy ? <Button variant="outline" onClick={() => { stop.current = true; }}>Stop after current student</Button> : <>
          {ready.length > 0 && <Button disabled={!confirmed} onClick={() => void run()}>Send {ready.length} {ready.length === 1 ? "invitation" : "invitations"}</Button>}
          <Button variant="outline" onClick={clear}>Clear list</Button>
        </>}
      </div>
    </>}
  </section>;
}
