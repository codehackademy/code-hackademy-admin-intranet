"use client";

import { usePathname } from "next/navigation";
import { Breadcrumbs } from "@/shared/src/ui/breadcrumbs";

export function CourseNavigation({name,id}:{name:string;id:string}) {
  const path=usePathname().split("/").filter(Boolean);
  const base="/courses/"+id;
  const items=[{label:"Home",href:"/"},{label:"Courses",href:"/courses"},{label:name,href:base}];
  if(path[2]) items.push({label:"Curriculum",href:base+"/curriculum"});
  if(path[2]==="projects" && path[3]) {
    const project=base+"/projects/"+path[3];
    items.push({label:path[3]==="new"?"New project":"Project",href:project});
    const labels:Record<string,string>={tasks:"Tasks",preview:"Preview",content:"Notes and instructions"};
    if(path[4]) items.push({label:labels[path[4]]??"Details",href:project+"/"+path[4]});
    if(path[4]==="tasks" && path[5]){
      const task=project+"/tasks/"+path[5];
      items.push({label:path[5]==="new"?"New task":"Task",href:task});
      if(path[6]) items.push({label:"Rubric",href:task+"/rubric"});
    }
  }
  return <Breadcrumbs items={items}/>;
}

// Show only the header and actions belonging to the active resource.
export function SectionHeader({level,children}:{level:"course"|"project";children:React.ReactNode}) {
  const path=usePathname().split("/").filter(Boolean);
  if(level==="course" && path[2]==="projects") return null;
  if(level==="project" && path[4]==="tasks" && path[5]) return null;
  return children;
}
