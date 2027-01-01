"use server";

import { inviteUserSchema } from "@/shared/src/schemas/admin.ts";
import { requireAdmin } from "./guards";
import { getSupabase } from "./supabase";
import type { Outcome } from "./invite-csv";

export async function inviteStudentRow(name: string, email: string, target: string): Promise<Outcome> {
  const admin = await requireAdmin();
  if (admin.status !== "ACTIVE") return "Paused";
  if (typeof target !== "string" || target.split("|").length !== 2) return "Invalid";
  const [cohortId, courseId] = target.split("|");
  const input = inviteUserSchema.safeParse({role:"STUDENT", name, email, cohortId, courseId});
  if (!input.success) return "Invalid";
  const sb = await getSupabase();
  const address = input.data.email.toLowerCase();
  const prior = await sb.from("profiles").select("id").ilike("email", address.replace(/[%_]/g, "\\$&")).limit(1);
  if (prior.error) return "Paused";
  if (prior.data?.length) return "Existing account";
  const { data, error } = await sb.functions.invoke("invite-user", {body:{...input.data, email:address}});
  if (!error && data?.id && data.role === "STUDENT") return "Sent";
  const status = (error as {context?: Response} | null)?.context?.status;
  if (status === 409) return "Existing account";
  if (status === 400) return "Invalid";
  if (status && [401,403,404,429].includes(status)) return "Paused";
  return "Check account";
}
