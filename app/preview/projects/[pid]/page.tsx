import Image from "next/image";
import { notFound } from "next/navigation";
import { AppShell } from "@/shared/src/ui/app-shell";
import { STUDENT_NAV } from "@/shared/src/student/nav.ts";
import { ProjectView } from "@/shared/src/student/project-view";
import { requireAdmin } from "@/lib/guards";
import { buildProjectPreview } from "@/lib/preview-model";
import { adminTz } from "@/lib/tz";

export const metadata = { title: "Student preview", robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * The student's project page, rendered with the very same component the student app uses.
 * It is shown inside an iframe so the page's own responsive layout reacts to the chosen device width.
 */
export default async function PreviewFrame({ params, searchParams }: { params: Promise<{ pid: string }>; searchParams: Promise<{ cc?: string }> }) {
  const me = await requireAdmin();
  const { pid } = await params;
  const { cc } = await searchParams;
  const preview = await buildProjectPreview(pid, cc, adminTz(me));
  if (!preview) notFound();
  return (
    <div data-app="student">
      <AppShell
        appLabel="Student"
        logo={<Image src="/brand/logo.png" alt="Code Hackademy" width={1200} height={212} className="h-5 w-auto" />}
        nav={STUDENT_NAV}
        inertNav
        userName="Preview student"
        userMeta="How students see this page"
      >
        <ProjectView model={preview.model} backLink={<span className="text-sm font-bold text-steel">&larr; {preview.model.courseName}</span>} />
      </AppShell>
    </div>
  );
}
