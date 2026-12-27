export type ProjectOption = { folder:string; version:string; revision:string };
export type Pin = ProjectOption & { id:string; tasks:string[] };

export function projectChoices(versions:ProjectOption[]|null,current:Pin|null,folder:string) {
  const saved = current?.folder===folder ? current : null;
  const choices = (versions ?? []).filter(v=>v.folder===folder &&
    !(saved && v.revision===saved.revision && v.version===saved.version));
  return [
    ...(saved ? [{value:"keep",label:saved.version+" · "+saved.revision.slice(0,10)+" (saved)"}] : []),
    ...choices.map(v=>({value:v.version+"@"+v.revision,label:v.version+" · "+v.revision.slice(0,10)}))
  ];
}

export function taskBinding(fd:FormData) {
  const folder = String(fd.get("githubTask") ?? "");
  const version = String(fd.get("versionPin") ?? "");
  return folder && folder!=="-" && version ? {github_version_id:version,github_task_folder:folder}
    : {github_version_id:null,github_task_folder:null};
}
