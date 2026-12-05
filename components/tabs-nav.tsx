"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/shared/src/ui";

export type Tab = { href: string; label: string; exact?: boolean };

/** Section tabs for a detail page. They wrap onto extra lines on small screens, so every tab stays visible. */
export function TabsNav({ tabs, label }: { tabs: Tab[]; label: string }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="mb-6 mt-4 border-b border-line">
      <ul className="flex flex-wrap gap-x-5 gap-y-0">
        {tabs.map((t) => {
          const active = t.exact ? path === t.href : path === t.href || path.startsWith(`${t.href}/`);
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={active ? "page" : undefined} className={cn("inline-flex min-h-11 items-center border-b-2 px-1 text-sm font-bold", active ? "border-orange" : "border-transparent hover:border-ink")}>{t.label}</Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
