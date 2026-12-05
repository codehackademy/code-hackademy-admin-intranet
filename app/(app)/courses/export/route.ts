import { formatLongDate } from "@/lib/format";
import { buildCurriculumPdf } from "@/lib/curriculum-pdf";
import { requireAdmin } from "@/lib/guards";
import { getSupabase } from "@/lib/supabase";
import { adminTz } from "@/lib/tz";

export const dynamic = "force-dynamic";

/** Downloads the curriculum of every course as one branded PDF (one section per course). */
export async function GET() {
  const me = await requireAdmin();
  const sb = await getSupabase();
  const { data: courses } = await sb.from("courses").select("id, name").order("name");
  const { data: projects } = await sb.from("projects").select("course_id, title, summary, sequence_no").order("sequence_no");
  const list = (courses ?? []).map((c) => ({ name: c.name, projects: (projects ?? []).filter((p) => p.course_id === c.id).map((p) => ({ title: p.title, summary: p.summary ?? "" })) }));
  if (!list.length) return new Response("There are no courses to export yet.", { status: 404 });
  const bytes = await buildCurriculumPdf(list, formatLongDate(new Date(), adminTz(me)));
  return new Response(Buffer.from(bytes), {
    headers: { "content-type": "application/pdf", "content-disposition": 'attachment; filename="code-hackademy-curriculum.pdf"', "cache-control": "no-store" },
  });
}
