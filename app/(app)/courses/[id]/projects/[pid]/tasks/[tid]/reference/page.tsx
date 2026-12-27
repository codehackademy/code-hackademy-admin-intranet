import { redirect } from "next/navigation";

export default async function RetiredEditor({params}:{params:Promise<{id:string;pid:string;tid:string}>}) {
  const {id,pid,tid}=await params;
  redirect(`/courses/${id}/projects/${pid}/tasks/${tid}`);
}
