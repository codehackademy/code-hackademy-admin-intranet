import { Card } from "@/shared/src/ui";
import { ActionForm, FormInput, FormSelect, FormTextarea } from "@/shared/src/ui/action-form";
import { RUNTIME_STACKS } from "@/shared/src/constants.ts";
import { ProblemsPanel } from "@/components/problems-panel";
import { problems, getCourse } from "@/lib/content-queries";
import { publishCourse, updateCourse } from "@/lib/content-actions";

export const metadata = { title: "Course" };

export default async function CourseOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await getCourse(id);
  const probs = await problems("course_publish_problems", { p_course: id });
  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      <Card>
        <h2 className="mb-4 font-display text-lg font-extrabold">Details</h2>
        <ActionForm action={updateCourse.bind(null, id)} submitLabel="Save course">
          <FormInput name="name" label="Name" required defaultValue={c.name} />
          <p className="text-xs text-steel">Slug: <span className="font-mono">{c.slug}</span> (fixed once created)</p>
          <FormSelect name="runtimeStack" label="Runtime stack" required defaultValue={c.runtime_stack} options={RUNTIME_STACKS.map((r) => ({ value: r, label: r }))} />
          <FormTextarea name="description" label="Description" defaultValue={c.description} />
        </ActionForm>
      </Card>
      <ProblemsPanel noun="course" status={c.status} problems={probs} action={publishCourse.bind(null, id)} />
    </div>
  );
}
