"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { DndContext, KeyboardSensor, type Announcements, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Alert, Badge, cn } from "@/shared/src/ui";

export type SortableItem = { id: string; title: string; href: string; meta?: string; status?: string; actions?: { label: string; href: string }[] };
type Result = { ok: boolean; message: string };

/**
 * Reorderable list. Drag the handle (mouse, touch: press and hold, or keyboard: focus the handle, press Space, then arrow keys),
 * or use the Up and Down buttons. Every change is saved immediately; if saving fails the list returns to its saved order
 * and says so.
 */
export function SortableList({ items, action, noun }: { items: SortableItem[]; action: (ids: string[]) => Promise<Result>; noun: string }) {
  // Remount when the server's order changes (after a save or an edit elsewhere) so the list always reflects the saved order.
  return <SortableInner key={items.map((i) => i.id).join("|")} items={items} action={action} noun={noun} />;
}

function SortableInner({ items, action, noun }: { items: SortableItem[]; action: (ids: string[]) => Promise<Result>; noun: string }) {
  const [order, setOrder] = useState(items);
  const [status, setStatus] = useState<Result | null>(null);
  const [pending, start] = useTransition();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function persist(next: SortableItem[]) {
    const previous = order;
    setOrder(next);
    setStatus(null);
    start(async () => {
      try {
        const res = await action(next.map((i) => i.id));
        if (!res.ok) setOrder(previous);
        setStatus(res);
      } catch {
        setOrder(previous);
        setStatus({ ok: false, message: "The new order couldn't be saved, so the list was put back. Please try again." });
      }
    });
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= order.length || from === to) return;
    persist(arrayMove(order, from, to));
  }

  // Screen-reader announcements in plain language (titles and positions instead of internal ids).
  const titleOf = (id: string | number) => order.find((i) => i.id === id)?.title ?? "item";
  const posOf = (id: string | number) => order.findIndex((i) => i.id === id) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}. It is at position ${posOf(active.id)} of ${order.length}.`,
    onDragOver: ({ active, over }) => (over ? `${titleOf(active.id)} is now over position ${posOf(over.id)} of ${order.length}.` : undefined),
    onDragEnd: ({ active, over }) => (over ? `${titleOf(active.id)} was dropped at position ${posOf(over.id)}. Saving.` : `${titleOf(active.id)} was dropped. The order is unchanged.`),
    onDragCancel: ({ active }) => `Reordering cancelled. ${titleOf(active.id)} is back at position ${posOf(active.id)}.`,
  };

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    move(order.findIndex((i) => i.id === e.active.id), order.findIndex((i) => i.id === e.over!.id));
  }

  return (
    <div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} accessibility={{ announcements, screenReaderInstructions: { draggable: "To pick up an item, press Space. Use the arrow keys to move it, Space to drop it, or Escape to cancel." } }}>
        <SortableContext items={order.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ol className="space-y-2" aria-label={`${noun} order`}>
            {order.map((item, i) => (
              <Row key={item.id} item={item} index={i} count={order.length} disabled={pending} onMove={move} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <div className="mt-3 min-h-10" role="status" aria-live="polite">
        {pending ? <p className="text-sm text-steel">Saving the new order…</p> : null}
        {!pending && status ? <Alert tone={status.ok ? "success" : "danger"}>{status.message}</Alert> : null}
      </div>
      <p className="mt-1 text-xs text-steel">Drag the handle to reorder (press and hold on touch screens), or use the arrows. Changes save automatically.</p>
    </div>
  );
}

function Row({ item, index, count, disabled, onMove }: { item: SortableItem; index: number; count: number; disabled: boolean; onMove: (from: number, to: number) => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("flex flex-wrap items-center gap-2 rounded-card border border-line bg-white p-3 shadow-card", isDragging && "relative z-10 border-orange shadow-lg")}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Reorder ${item.title}. Position ${index + 1} of ${count}.`}
        className="inline-flex size-10 shrink-0 cursor-grab touch-none items-center justify-center rounded-ui text-steel hover:bg-ink/5 active:cursor-grabbing"
      >
        <GripVertical aria-hidden className="size-5" />
      </button>
      <span className="w-6 shrink-0 text-center font-mono text-xs text-steel">{index + 1}</span>
      <Link href={item.href} className="min-w-0 flex-1 basis-40 py-1">
        <span className="block truncate font-bold">{item.title}</span>
        {item.meta ? <span className="block truncate text-xs text-steel">{item.meta}</span> : null}
      </Link>
      {item.status ? <Badge tone={item.status === "PUBLISHED" ? "success" : "neutral"}>{item.status}</Badge> : null}
      {item.actions?.map((a) => (
        <Link key={a.href} href={a.href} className="inline-flex min-h-10 items-center rounded-ui border-2 border-ink px-3 text-sm font-bold hover:bg-orange-soft">{a.label}<span className="sr-only"> {item.title}</span></Link>
      ))}
      <button type="button" aria-label={`Move ${item.title} up`} disabled={disabled || index === 0} onClick={() => onMove(index, index - 1)} className="inline-flex size-10 items-center justify-center rounded-ui border border-line disabled:opacity-30"><ArrowUp aria-hidden className="size-4" /></button>
      <button type="button" aria-label={`Move ${item.title} down`} disabled={disabled || index === count - 1} onClick={() => onMove(index, index + 1)} className="inline-flex size-10 items-center justify-center rounded-ui border border-line disabled:opacity-30"><ArrowDown aria-hidden className="size-4" /></button>
    </li>
  );
}
