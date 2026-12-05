"use client";

import { useState } from "react";
import { Markdown } from "@/shared/src/ui/markdown.tsx";
import { Textarea } from "@/shared/src/ui";
import { useFieldError } from "@/shared/src/ui/action-form";
import { cn } from "@/shared/src/ui";

/** Markdown textarea with a Write / Preview switch. The preview is sanitized; raw HTML is never rendered. */
export function MarkdownField({ name, label, defaultValue = "", hint }: { name: string; label: string; defaultValue?: string; hint?: string }) {
  const [value, setValue] = useState(defaultValue);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const error = useFieldError(name);
  const tabBtn = (t: "write" | "preview", text: string) => (
    <button type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("min-h-10 rounded-ui px-4 text-sm font-bold", tab === t ? "bg-ink text-white" : "bg-white text-ink")}>{text}</button>
  );
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={name} className="text-sm font-bold">{label}</label>
        <div role="tablist" aria-label={`${label} mode`} className="flex gap-1 rounded-ui border border-line p-1">{tabBtn("write", "Write")}{tabBtn("preview", "Preview")}</div>
      </div>
      <Textarea id={name} name={name} value={value} onChange={(e) => setValue(e.target.value)} className={cn("min-h-64 font-mono", tab === "preview" && "hidden")} aria-describedby={`${name}-msg`} aria-invalid={error ? true : undefined} />
      {tab === "preview" ? <div className="min-h-64 rounded-ui border-2 border-ink/20 bg-white p-4">{value.trim() ? <Markdown>{value}</Markdown> : <p className="text-sm text-steel">Nothing to preview yet.</p>}</div> : null}
      <p id={`${name}-msg`} className={cn("text-xs", error ? "font-semibold text-danger" : "text-steel")}>{error ?? hint}</p>
    </div>
  );
}
