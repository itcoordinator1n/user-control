"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface GroupedListProps {
  title?: string;
  children: ReactNode;
  className?: string;
}

/** Lista agrupada estilo iOS "inset grouped": tarjeta con filas separadas. */
export function GroupedList({ title, children, className }: GroupedListProps) {
  return (
    <section className={cn("space-y-2", className)}>
      {title && (
        <h3 className="px-4 text-xs font-medium uppercase tracking-wide text-muted-foreground sm:px-1">
          {title}
        </h3>
      )}
      <div className="overflow-hidden rounded-xl border bg-card text-card-foreground">
        <ul role="list" className="divide-y">{children}</ul>
      </div>
    </section>
  );
}

export interface GroupedListItemProps {
  label: ReactNode;
  value?: ReactNode;
  href?: string;
  onClick?: () => void;
  icon?: LucideIcon;
  trailing?: ReactNode;
  destructive?: boolean;
  disabled?: boolean;
  className?: string;
}

export function GroupedListItem({
  label, value, href, onClick, icon: Icon, trailing, destructive, disabled, className,
}: GroupedListItemProps) {
  const navega = Boolean(href || onClick);

  const contenido = (
    <>
      {Icon && (
        <Icon
          className={cn("h-5 w-5 shrink-0", destructive ? "text-destructive" : "text-muted-foreground")}
          aria-hidden="true"
        />
      )}
      {/* El separador queda alineado con el texto, no con el icono */}
      <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className={cn("truncate text-sm font-medium", destructive && "text-destructive")}>{label}</div>
          {value !== undefined && value !== null && value !== "" && (
            <div className="truncate text-sm text-muted-foreground">{value}</div>
          )}
        </div>
        {trailing && <div className="shrink-0 text-sm text-muted-foreground">{trailing}</div>}
        {navega && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />}
      </div>
    </>
  );

  const base = cn(
    "flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left transition-colors",
    navega && !disabled && "hover:bg-accent/60 active:bg-accent focus-visible:outline-none focus-visible:bg-accent",
    disabled && "pointer-events-none opacity-50",
    className,
  );

  return (
    <li>
      {href ? (
        <Link href={href} className={base} aria-disabled={disabled}>
          {contenido}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} disabled={disabled} className={base}>
          {contenido}
        </button>
      ) : (
        <div className={base}>{contenido}</div>
      )}
    </li>
  );
}
