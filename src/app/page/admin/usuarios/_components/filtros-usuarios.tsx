"use client";

import { forwardRef } from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type {
  CatalogosUsuario,
  EstadoFiltro,
  Facetas,
  FlagFiltro,
  UsuariosParams,
} from "../_lib/usuarios.api";

interface ChipProps {
  activo: boolean;
  children: React.ReactNode;
  onClick?: () => void;
  menu?: boolean;
  "aria-pressed"?: boolean;
}

// forwardRef: DropdownMenuTrigger con `asChild` necesita la ref del botón
const Chip = forwardRef<HTMLButtonElement, ChipProps>(function Chip(
  { activo, children, onClick, menu = false, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      {...rest}
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors lg:h-8 lg:text-xs",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        activo
          ? "border-primary bg-primary/10 text-primary"
          : "border-input bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground",
      )}
    >
      {activo && !menu && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
      {children}
      {menu && <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />}
    </button>
  );
});

const FLAGS: { value: FlagFiltro; label: string }[] = [
  { value: "no_email", label: "Sin correo" },
  { value: "no_phone", label: "Sin teléfono" },
  { value: "pwd_pending", label: "Clave pendiente" },
];

const ESTADOS: { value: EstadoFiltro; label: string }[] = [
  { value: "active", label: "Activos" },
  { value: "inactive", label: "Inactivos" },
  { value: "all", label: "Todos" },
];

export interface FiltrosUsuariosProps {
  params: UsuariosParams;
  onChange: (cambios: Partial<UsuariosParams>) => void;
  facetas?: Facetas;
  catalogos?: CatalogosUsuario;
}

/** Fila desplazable de chips: Área ▾ · Rol ▾ · Estado ▾ · Sin correo · Sin teléfono · Clave pendiente. */
export function FiltrosUsuarios({ params, onChange, facetas, catalogos }: FiltrosUsuariosProps) {
  // Opciones: catálogo completo (si llegó) con recuento de facetas; si no, solo facetas
  const areas = (catalogos?.areas ?? facetas?.areas ?? []).map((a) => ({
    ...a,
    count: facetas?.areas.find((f) => f.id === a.id)?.count,
  }));
  const roles = (catalogos?.roles ?? facetas?.roles ?? []).map((r) => ({
    ...r,
    count: facetas?.roles.find((f) => f.id === r.id)?.count,
  }));

  const areaActiva = areas.find((a) => a.id === params.area);
  const rolActivo = roles.find((r) => r.id === params.role);
  const estadoActivo = ESTADOS.find((e) => e.value === params.status)!;

  const alternarFlag = (f: FlagFiltro) =>
    onChange({ flags: params.flags.includes(f) ? params.flags.filter((x) => x !== f) : [...params.flags, f] });

  return (
    <div
      role="group"
      aria-label="Filtros"
      className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Chip activo={params.area != null} menu aria-label="Filtrar por área">
            {areaActiva ? areaActiva.name : "Área"}
          </Chip>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 w-64 overflow-y-auto">
          <DropdownMenuRadioGroup
            value={params.area == null ? "" : String(params.area)}
            onValueChange={(v) => onChange({ area: v ? Number(v) : null })}
          >
            <DropdownMenuRadioItem value="" className="min-h-10">Todas las áreas</DropdownMenuRadioItem>
            {areas.map((a) => (
              <DropdownMenuRadioItem key={a.id} value={String(a.id)} className="min-h-10 justify-between gap-3">
                <span className="truncate">{a.name}</span>
                {a.count != null && <span className="text-xs text-muted-foreground tabular-nums">{a.count}</span>}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Chip activo={params.role != null} menu aria-label="Filtrar por rol">
            {rolActivo ? rolActivo.name : "Rol"}
          </Chip>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 w-72 overflow-y-auto">
          <DropdownMenuRadioGroup
            value={params.role == null ? "" : String(params.role)}
            onValueChange={(v) => onChange({ role: v ? Number(v) : null })}
          >
            <DropdownMenuRadioItem value="" className="min-h-10">Todos los roles</DropdownMenuRadioItem>
            {roles.map((r) => (
              <DropdownMenuRadioItem key={r.id} value={String(r.id)} className="min-h-10 justify-between gap-3">
                <span className="truncate">
                  {r.name}
                  {"area" in r && r.area ? <span className="text-muted-foreground"> · {r.area}</span> : null}
                </span>
                {r.count != null && <span className="text-xs text-muted-foreground tabular-nums">{r.count}</span>}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Chip activo={params.status !== "active"} menu aria-label="Filtrar por estado">
            {estadoActivo.label}
          </Chip>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-48">
          <DropdownMenuRadioGroup value={params.status} onValueChange={(v) => onChange({ status: v as EstadoFiltro })}>
            {ESTADOS.map((e) => {
              const n =
                e.value === "active" ? facetas?.status.active
                : e.value === "inactive" ? facetas?.status.inactive
                : facetas ? facetas.status.active + facetas.status.inactive : undefined;
              return (
                <DropdownMenuRadioItem key={e.value} value={e.value} className="min-h-10 justify-between gap-3">
                  <span>{e.label}</span>
                  {n != null && <span className="text-xs text-muted-foreground tabular-nums">{n}</span>}
                </DropdownMenuRadioItem>
              );
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <span className="hidden w-px self-stretch bg-border sm:block" aria-hidden="true" />

      {FLAGS.map((f) => {
        const activo = params.flags.includes(f.value);
        return (
          <Chip key={f.value} activo={activo} aria-pressed={activo} onClick={() => alternarFlag(f.value)}>
            {f.label}
          </Chip>
        );
      })}
    </div>
  );
}
