"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Trash2, X } from "lucide-react";
import { Alert, Button, Card, Input } from "@/shared/src/ui";
import { REFERENCE_IMAGES } from "@/shared/src/constants.ts";
import { deleteTaskImage, uploadTaskImage } from "@/lib/content-actions";
import type { TaskImage } from "@/lib/images";

export type QueuedImage = { key: string; file: File; caption: string; preview: string };

/** Client-side friendly checks (the server re-checks the real file bytes). */
export function useImageQueue(existingCount = 0) {
  const [items, setItems] = useState<QueuedImage[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const add = (files: FileList | null) => {
    if (!files) return;
    const next: QueuedImage[] = [];
    const issues: string[] = [];
    for (const f of Array.from(files)) {
      if (!(REFERENCE_IMAGES.types as readonly string[]).includes(f.type)) issues.push(`${f.name} isn't a PNG, JPEG, WebP or GIF image.`);
      else if (f.size > REFERENCE_IMAGES.maxBytes) issues.push(`${f.name} is larger than ${REFERENCE_IMAGES.maxBytes / 1024 / 1024} MB.`);
      else if (existingCount + items.length + next.length >= REFERENCE_IMAGES.maxPerTask) issues.push(`Only ${REFERENCE_IMAGES.maxPerTask} images fit on a task. ${f.name} was skipped.`);
      else next.push({ key: `${f.name}-${f.size}-${f.lastModified}-${Math.random()}`, file: f, caption: "", preview: URL.createObjectURL(f) });
    }
    setProblems(issues);
    setItems((cur) => [...cur, ...next]);
  };
  const remove = (key: string) => setItems((cur) => { cur.filter((i) => i.key === key).forEach((i) => URL.revokeObjectURL(i.preview)); return cur.filter((i) => i.key !== key); });
  const setCaption = (key: string, caption: string) => setItems((cur) => cur.map((i) => (i.key === key ? { ...i, caption } : i)));
  const clear = () => setItems((cur) => { cur.forEach((i) => URL.revokeObjectURL(i.preview)); return []; });
  return { items, problems, add, remove, setCaption, clear };
}
export type ImageQueue = ReturnType<typeof useImageQueue>;

/** File picker with previews and a caption per image. Used on "New task" (uploads after the task is created) and "Task settings". */
export function ImagePicker({ queue, disabled }: { queue: ImageQueue; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-bold">Reference images <span className="font-normal text-steel">(optional)</span></p>
        <p className="text-xs text-steel">Screenshots of what the finished solution should look like. PNG, JPEG, WebP or GIF, up to {REFERENCE_IMAGES.maxBytes / 1024 / 1024} MB each, {REFERENCE_IMAGES.maxPerTask} per task.</p>
      </div>
      <input ref={input} id="reference-image-input" type="file" accept={REFERENCE_IMAGES.types.join(",")} multiple className="sr-only" disabled={disabled}
        onChange={(e) => { queue.add(e.target.files); e.target.value = ""; }} />
      <Button type="button" variant="outline" disabled={disabled} onClick={() => input.current?.click()}><ImagePlus aria-hidden className="size-4" /> Choose images</Button>
      {queue.problems.length ? <Alert tone="danger"><ul className="list-disc pl-5">{queue.problems.map((p) => <li key={p}>{p}</li>)}</ul></Alert> : null}
      {queue.items.length ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {queue.items.map((it) => (
            <li key={it.key} className="rounded-ui border border-line bg-white p-2">
              <div className="flex items-start gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
                <img src={it.preview} alt={`Preview of ${it.file.name}`} className="h-20 w-28 shrink-0 rounded border border-line object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold">{it.file.name}</p>
                  <Input aria-label={`Caption for ${it.file.name}`} placeholder="Caption (optional)" maxLength={200} value={it.caption} onChange={(e) => queue.setCaption(it.key, e.target.value)} className="mt-1 min-h-9 text-xs" disabled={disabled} />
                </div>
                <button type="button" aria-label={`Remove ${it.file.name}`} onClick={() => queue.remove(it.key)} disabled={disabled} className="inline-flex size-9 shrink-0 items-center justify-center rounded-ui hover:bg-ink/5"><X aria-hidden className="size-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Uploads queued images one request at a time. Returns how many failed. */
export async function uploadQueue(taskId: string, items: QueuedImage[], onProgress?: (done: number, total: number) => void): Promise<{ failed: string[] }> {
  const failed: string[] = [];
  let done = 0;
  for (const it of items) {
    const fd = new FormData();
    fd.set("file", it.file);
    fd.set("caption", it.caption);
    try {
      const r = await uploadTaskImage(taskId, fd);
      if (!r?.ok) failed.push(r?.message ?? `${it.file.name} failed.`);
    } catch {
      failed.push(`${it.file.name} couldn't be uploaded.`);
    }
    onProgress?.(++done, items.length);
  }
  return { failed };
}

/** Edit mode: existing images with delete, plus an uploader. */
export function ReferenceImagesManager({ taskId, images }: { taskId: string; images: TaskImage[] }) {
  const router = useRouter();
  const queue = useImageQueue(images.length);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState<{ ok: boolean; messages: string[] } | null>(null);

  async function upload() {
    setBusy(true); setResult(null);
    const { failed } = await uploadQueue(taskId, queue.items, (d, t) => setProgress(`Uploading ${d} of ${t}…`));
    setBusy(false); setProgress("");
    if (failed.length === 0) { setResult({ ok: true, messages: [`${queue.items.length} image${queue.items.length === 1 ? "" : "s"} uploaded.`] }); queue.clear(); }
    else setResult({ ok: false, messages: failed });
    router.refresh();
  }

  return (
    <Card className="space-y-5">
      <h2 className="font-display text-lg font-extrabold">Reference images ({images.length}/{REFERENCE_IMAGES.maxPerTask})</h2>
      {images.length === 0 ? <p className="text-sm text-steel">No reference images yet.</p> : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {images.map((img, i) => (
            <li key={img.id}>
              <figure className="rounded-ui border border-line bg-white p-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                <img src={img.url} alt={img.caption || `Reference screenshot ${i + 1}`} loading="lazy" className="w-full rounded border border-line" />
                <figcaption className="mt-2 flex items-start justify-between gap-2 text-xs">
                  <span className="min-w-0"><span className="block font-bold">{img.caption || img.filename}</span>{img.caption ? <span className="block truncate text-steel">{img.filename}</span> : null}</span>
                  <form action={deleteTaskImage.bind(null, taskId, img.id)}>
                    <button type="submit" aria-label={`Delete ${img.caption || img.filename}`} className="inline-flex min-h-9 items-center gap-1 rounded-ui px-2 font-bold text-danger hover:bg-danger-soft"><Trash2 aria-hidden className="size-4" /> Delete</button>
                  </form>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      )}
      <ImagePicker queue={queue} disabled={busy} />
      {queue.items.length ? <Button type="button" disabled={busy} onClick={upload}>{busy ? progress || "Uploading…" : `Upload ${queue.items.length} image${queue.items.length === 1 ? "" : "s"}`}</Button> : null}
      <div role="status" aria-live="polite">
        {result ? <Alert tone={result.ok ? "success" : "danger"}>{result.messages.length > 1 ? <ul className="list-disc pl-5">{result.messages.map((m) => <li key={m}>{m}</li>)}</ul> : result.messages[0]}</Alert> : null}
      </div>
    </Card>
  );
}
