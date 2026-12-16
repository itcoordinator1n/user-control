"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface StickyToolbarProps {
  children: ReactNode;
  className?: string;
}

/**
 * Barra de acciones: fija abajo en móvil (respeta la safe-area) y estática,
 * alineada a la derecha, a partir de `md`. Quien la use en móvil debe dejar
 * padding inferior en el contenido (`pb-24 md:pb-0`) para que no tape nada.
 */
export function StickyToolbar({ children, className }: StickyToolbarProps) {
  return (
    <div
      role="toolbar"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t bg-background/95 px-4 pt-3 backdrop-blur",
        "pb-[calc(0.75rem+env(safe-area-inset-bottom))]",
        "md:static md:inset-auto md:z-auto md:justify-end md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none",
        "[&>*]:flex-1 md:[&>*]:flex-none",
        className,
      )}
    >
      {children}
    </div>
  );
}
