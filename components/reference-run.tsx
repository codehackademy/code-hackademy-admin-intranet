import { revalidatePath } from "next/cache";
import { Card } from "@/shared/src/ui";
import { ActionForm, type FormState } from "@/shared/src/ui/action-form";
import { getSupabase } from "@/lib/supabase";
import { requireAdmin } from "@/lib/guards";

async function check(task: string, config: string, enqueue: boolean): Promise<string> {
  await requireAdmin();
  const { data, error } = await (await getSupabase()).rpc("reference_evaluation", {
    p_task: task, p_config: config, p_enqueue: enqueue,
  });
  return error || typeof data !== "string" ? "unavailable" : data;
}

const messages: Record<string, string> = {
  ready: "Save any changes first. Arbiter will test the saved configuration.",
  queued: "Queued for evaluation.",
  dispatching: "Sending to a runner.",
  dispatched: "Waiting for the runner to start.",
  uncertain: "Waiting for dispatch confirmation.",
  running: "Waiting for the verified result.",
  failed: "No pass recorded. Check the configuration and runner before retrying.",
  cancelled: "The evaluation was cancelled.",
  unsupported: "This saved configuration has no supported reference runner.",
  certified: "Verified at 100% for this saved configuration.",
};

export async function ReferenceRun({ task, config }: { task: string; config: string }) {
  const state = await check(task, config, false);
  const canRun = ["ready", "failed", "cancelled"].includes(state);
  async function act(): Promise<FormState> {
    "use server";
    const next = await check(task, config, canRun);
    revalidatePath("/", "layout");
    if (!messages[next] || next === "unsupported") return { message: "Refresh the task and check the saved configuration." };
    return { ok: true };
  }
  return (
    <Card className="space-y-3 text-sm">
      <h2 className="font-display text-lg font-extrabold">Reference solution</h2>
      <p>{messages[state] ?? "Reference status unavailable."}</p>
      {state !== "certified" && state !== "unsupported" ? (
        <ActionForm action={act} submitLabel={canRun ? "Run reference solution" : "Refresh status"}
          pendingLabel={canRun ? "Queueing…" : "Checking…"}>
          <p className="text-steel">Publishing requires a verified 100% result.</p>
        </ActionForm>
      ) : null}
    </Card>
  );
}
