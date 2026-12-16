"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { ChevronRight, Shield, ShieldAlert } from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/system";
import { cn } from "@/lib/utils";
import type { Rol } from "../_lib/roles.api";
import { esEscritorio, rutas } from "../_lib/navegacion";

export interface EstadoRol {
  tone: StatusTone;
  label: string;
}

/**
 * Marcas de un rol: "sensible" (concede administración), "sin uso" (0 usuarios
 * activos) y "revisar" (sin plataforma). Pueden darse varias a la vez.
 */
export function estadosRol(r: Rol): EstadoRol[] {
  const out: EstadoRol[] = [];
  if (r.sensitive) out.push({ tone: "bad", label: "Sensible" });
  if (r.activeUsersCount === 0) out.push({ tone: "neutral", label: "Sin uso" });
  if (!r.platform) out.push({ tone: "warn", label: "Revisar" });
  return out;
}

/** "permisos · Planta · 12 usuarios · 8 permisos" */
export function subtituloRol(r: Rol): string {
  const n = (v: number, s: string, p: string) => `${v} ${v === 1 ? s : p}`;
  return [
    r.platform?.name ?? "Sin plataforma",
    r.area?.name,
    n(r.usersCount, "usuario", "usuarios"),
    r.legado && r.permissionsCount === 0 ? null : n(r.permissionsCount, "permiso", "permisos"),
  ]
    .filter(Boolean)
    .join(" · ");
}

export interface FilaRolProps {
  rol: Rol;
  seleccionado?: boolean;
  /** En `lg+` se llama en vez de navegar (split view). */
  onSeleccionar?: (id: number) => void;
}

/** Fila de 56px: icono, nombre, `plataforma · área · N usuarios · N permisos`, marcas y chevron. */
export function FilaRol({ rol: r, seleccionado = false, onSeleccionar }: FilaRolProps) {
  const estados = estadosRol(r);
  const Icono = r.sensitive ? ShieldAlert : Shield;

  const alClic = (e: MouseEvent<HTMLAnchorElement>) => {
    // Clic normal en escritorio → panel derecho; con modificadores o en móvil → navegación real
    if (onSeleccionar && esEscritorio() && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
      e.preventDefault();
      onSeleccionar(r.id);
    }
  };

  return (
    <li>
      <Link
        href={rutas.detalle(r.id)}
        onClick={alClic}
        aria-current={seleccionado ? "true" : undefined}
        className={cn(
          "flex min-h-14 items-center gap-3 px-4 py-2 transition-colors",
          "hover:bg-accent/60 active:bg-accent focus-visible:outline-none focus-visible:bg-accent",
          seleccionado && "bg-primary/10 hover:bg-primary/15",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
            r.sensitive ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300" : "bg-muted text-muted-foreground",
          )}
        >
          <Icono className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{r.name}</div>
          <div className="truncate text-xs text-muted-foreground tabular-nums">{subtituloRol(r)}</div>
        </div>
        {estados.length > 0 && (
          <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center">
            {estados.map((e) => (
              <StatusBadge key={e.label} tone={e.tone}>{e.label}</StatusBadge>
            ))}
          </div>
        )}
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70 lg:hidden" aria-hidden="true" />
      </Link>
    </li>
  );
}
