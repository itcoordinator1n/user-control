"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type StatusTone = "ok" | "warn" | "bad" | "neutral" | "info" | "violet";

// Misma receta que conciliacion/_components/badges.tsx: fondo claro + texto oscuro,
// invertido en dark con /60 de opacidad.
const TONE_CLASS: Record<StatusTone, string> = {
  ok: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200",
  warn: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200",
  bad: "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200",
  neutral: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  info: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200",
  violet: "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-200",
};

export interface StatusBadgeProps {
  tone: StatusTone;
  children: ReactNode;
  className?: string;
}

/** Pastilla única de estado. Usar siempre esta en Sistema en vez de Badge con clases sueltas. */
export function StatusBadge({ tone, children, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
        TONE_CLASS[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
