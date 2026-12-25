/** What staff are told for each API error code of the human-judging functions (spec 17). Unknown errors stay generic. */
export const STAFF_ERROR_MESSAGES: Record<string, string> = {
  NOT_FOUND: "That item doesn't exist, or it isn't in a cohort course you are assigned to.",
  CONFLICT: "That can't be done in the item's current state. Someone else may have claimed or changed it. Refresh and try again.",
  VALIDATION_FAILED: "Check the form: every criterion needs a score from 0 to 100, and reasons need at least 10 characters (5 for a suspension).",
  ALREADY_REVIEWED: "You have already reviewed this submission.",
  UNAUTHENTICATED: "Your session has ended. Sign in again.",
  GITHUB_USERNAME_TAKEN: "Another student has taken that GitHub username since it was requested. You can only decline this request.",
};
export const GENERIC_STAFF_ERROR = "Something went wrong. Try again in a moment.";

export function staffErrorMessage(code: string | null | undefined): string {
  return (code && STAFF_ERROR_MESSAGES[code]) || GENERIC_STAFF_ERROR;
}
