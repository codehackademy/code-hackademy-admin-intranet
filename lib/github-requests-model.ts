/** GitHub username change requests as the moderator screen shows them. Pure, so it can be tested. */

type One<T> = T | T[] | null | undefined;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export type RequestRow = {
  id: string;
  new_username: string;
  old_username: string | null;
  reason: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  decision_note: string | null;
  requested_at: string;
  decided_at: string | null;
  student: One<{ name: string | null }>;
  decider: One<{ name: string | null }>;
};

export type GithubRequestItem = {
  id: string;
  studentName: string;
  oldUsername: string | null;
  newUsername: string;
  /** A link a moderator can follow to look at the account, or null if the name is not a valid GitHub username. */
  profileUrl: string | null;
  reason: string | null;
  status: RequestRow["status"];
  decisionNote: string | null;
  deciderName: string | null;
  requestedAt: string;
  decidedAt: string | null;
};

const GITHUB_NAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
export const githubProfileUrl = (u: string): string | null => (GITHUB_NAME.test(u) ? `https://github.com/${u}` : null);

export function toRequestItems(rows: ReadonlyArray<RequestRow>): GithubRequestItem[] {
  return rows.map((r) => ({
    id: r.id, studentName: one(r.student)?.name ?? "Unknown student", oldUsername: r.old_username, newUsername: r.new_username,
    profileUrl: githubProfileUrl(r.new_username), reason: r.reason, status: r.status, decisionNote: r.decision_note,
    deciderName: one(r.decider)?.name ?? null, requestedAt: r.requested_at, decidedAt: r.decided_at,
  }));
}

/** Open requests first (oldest first, so nobody waits longest), then the latest decisions. */
export function splitRequests(items: ReadonlyArray<GithubRequestItem>): { pending: GithubRequestItem[]; decided: GithubRequestItem[] } {
  const pending = items.filter((i) => i.status === "PENDING").sort((a, b) => Date.parse(a.requestedAt) - Date.parse(b.requestedAt));
  const decided = items.filter((i) => i.status === "APPROVED" || i.status === "REJECTED").sort((a, b) => Date.parse(b.decidedAt ?? b.requestedAt) - Date.parse(a.decidedAt ?? a.requestedAt));
  return { pending, decided };
}
