import { DEFAULTS } from "@/shared/src/constants.ts";
import type { ProfileRow } from "@/shared/src/supabase/database.types.ts";

/** Times in the admin app are shown and edited in the admin's own time zone (default: the academy's, Africa/Lagos). */
export const adminTz = (me: Pick<ProfileRow, "timezone">) => me.timezone ?? DEFAULTS.defaultTimeZone;
