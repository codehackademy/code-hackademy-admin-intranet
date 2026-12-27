import { getSupabase } from "./supabase";
import { requireAdmin } from "./guards";

import type { ProjectOption, Pin } from "./github-selection";

export async function loadPin(projectId:string):Promise<Pin|null> {
  await requireAdmin();
  const sb = await getSupabase();
  const {data:project,error} = await sb.from("projects").select("github_version_id").eq("id",projectId).single();
  if (error || !project) throw Error("Project unavailable");
  if (!project.github_version_id) return null;
  const {data,error:problem} = await sb.from("github_project_versions")
    .select("id, folder, version, revision, tasks").eq("id",project.github_version_id).single();
  if (problem || !data) throw Error("Project revision unavailable");
  return data as Pin;
}

export async function options():Promise<ProjectOption[]|null> {
  await requireAdmin();
  try {
    const {data,error} = await (await getSupabase()).functions.invoke("github-projects",{body:{action:"list"}});
    return !error && Array.isArray(data?.versions) ? data.versions : null;
  } catch { return null; }
}

export async function resolvePin(fd:FormData, current?:string) {
  const selection = String(fd.get("githubVersion") ?? "");
  if (current && selection==="keep") return current;
  const [version,revision,...extra] = selection.split("@");
  const folder = fd.get("githubFolder");
  if (extra.length || !folder || !version || !revision) return null;
  try {
    const {data,error} = await (await getSupabase()).functions.invoke("github-projects",{
      body:{action:"pin",folder,version,revision}
    });
    return !error && typeof data?.id==="string" ? data.id as string : null;
  } catch { return null; }
}
