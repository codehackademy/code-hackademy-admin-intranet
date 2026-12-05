import { formatLongDate } from "@/lib/format";
import { buildCurriculumPdf } from "@/lib/curriculum-pdf";
import { requireAdmin } from "@/lib/guards";
import { getSupabase } from "@/lib/supabase";
import { adminTz } from "@/lib/tz";

export const dynamic = "force-dynamic";

/** Downloads the curriculum of one course as a branded PDF. Projects appear in the curriculum order. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdmin();
  const { id } = await params;
  const sb = await getSupabase();
  const { data: course } = await sb.from("courses").select("name, slug").eq("id", id).maybeSingle();
  if (!course) return new Response("Course not found", { status: 404 });
  const { data: projects } = await sb.from("projects").select("title, summary").eq("course_id", id).order("sequence_no");
  const bytes = await buildCurriculumPdf([{ name: course.name, projects: (projects ?? []).map((p) => ({ title: p.title, summary: p.summary ?? "" })) }], formatLongDate(new Date(), adminTz(me)));
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="code-hackademy-curriculum-${String(course.slug).replace(/[^a-z0-9-]/g, "")}.pdf"`,
      "cache-control": "no-store",
    },
  });
}
