"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormSelect } from "@/shared/src/ui/action-form";
import { projectChoices, type ProjectOption, type Pin } from "@/lib/github-selection";

export function ProjectFields({versions,current}:{versions:ProjectOption[]|null;current:Pin|null}) {
  const router = useRouter();
  const [folder,setFolder] = useState(current?.folder ?? "");
  const folders = Array.from(new Set([...(current ? [current.folder] : []),...(versions ?? []).map(v=>v.folder)]));
  const keep = current && current.folder===folder;
  const choices = projectChoices(versions,current,folder);
  return <fieldset className="space-y-4 rounded-ui border border-line p-4">
    <legend className="px-1 font-bold">Private GitHub project</legend>
    {current && <input type="hidden" name="previousPin" value={current.id}/>}
    <FormSelect name="githubFolder" label="Project folder" required defaultValue={current?.folder}
      options={folders.map(value=>({value,label:value}))}
      onChange={event=>setFolder(event.currentTarget.value)} />
    <FormSelect key={folder} name="githubVersion" label="Project version" required
      defaultValue={keep ? "keep" : ""} disabled={!folder}
      options={choices} hint="Each version stays on the selected commit until you change it."/>
    {!versions?.length && <p role="status" className="text-sm text-steel">{versions ? "No project versions with project.yml found." : "GitHub folders are unavailable. Check repository access."}</p>}
    <button type="button" className="text-sm font-bold underline" onClick={()=>router.refresh()}>Refresh GitHub folders</button>
  </fieldset>;
}

export function TaskFolder({pin,selected,automatic}:{pin:Pin|null;selected?:string|null;automatic:boolean}) {
  if (!pin) return automatic ? <p role="status">Choose a GitHub version in project settings before saving an Arbiter task.</p> : null;
  return <>
    <input type="hidden" name="versionPin" value={pin.id}/>
    <FormSelect name="githubTask" label="GitHub task folder" required={automatic}
      defaultValue={selected ?? (automatic ? "" : "-")}
      options={[...(automatic ? [] : [{value:"-",label:"No automatic tests"}]),...pin.tasks.map(value=>({value,label:value}))]}
      hint={pin.tasks.length ? pin.folder+"/"+pin.version+" · "+pin.revision.slice(0,10)+" · Only folders containing tests are shown."
        : "No test folders were found. Check this version in project settings."}/>
  </>;
}
