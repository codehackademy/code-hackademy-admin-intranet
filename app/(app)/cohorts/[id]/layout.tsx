import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/shared/src/ui";
import { TabsNav } from "@/components/tabs-nav";
import { requireAdmin } from "@/lib/guards";
import { getSupabase } from "@/lib/supabase";

export default async function CohortLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const { data: cohort } = await (await getSupabase()).from("cohorts").select("id, name, status").eq("id", id).maybeSingle();
  if (!cohort) notFound();
  const b = `/cohorts/${id}`;
  return (
    <>
      <Link href="/cohorts" className="text-sm font-bold underline">All cohorts</Link>
      <div className="mt-2 flex flex-wrap items-center gap-3"><h1 className="font-display text-2xl font-black sm:text-3xl">{cohort.name}</h1><Badge tone={cohort.status === "ACTIVE" ? "success" : "neutral"}>{cohort.status}</Badge></div>
      <TabsNav label="Cohort sections" tabs={[{ href: b, label: "Overview and courses", exact: true }, { href: `${b}/people`, label: "People" }, { href: `${b}/shared`, label: "Shared calendar" }]} />
      {children}
    </>
  );
}
