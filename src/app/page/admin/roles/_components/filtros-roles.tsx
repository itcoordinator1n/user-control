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
import type { FlagRol, Plataforma, Rol, RolesParams } from "../_lib/roles.api";

interface ChipProps {
  activo: boolean;
  children: React.ReactNode;
  onClick?: () => void;
  menu?: boolean;
  "aria-pressed"?: boolean;
  "aria-label"?: string;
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

const FLAGS: { value: FlagRol; label: string }[] = [
  { value: "sensibles", label: "Sensibles" },
  { value: "sin_usuarios", label: "Sin usuarios" },
];

export interface FiltrosRolesProps {
  params: RolesParams;
  onChange: (cambios: Partial<RolesParams>) => void;
  plataformas?: Plataforma[];
  /** Lista completa para contar roles por plataforma. */
  roles?: Rol[];
}

/** Fila desplazable de chips: Plataforma ▾ · Sensibles · Sin usuarios. */
export function FiltrosRoles({ params, onChange, plataformas = [], roles = [] }: FiltrosRolesProps) {
  const cuenta = (id: number) => roles.filter((r) => (id === 0 ? !r.platform : r.platform?.id === id)).length;
  // Plataformas del catálogo y, si no llegó, las que aparecen en los roles
  const opciones = plataformas.length
    ? plataformas
    : [...new Map(roles.flatMap((r) => (r.platform ? [[r.platform.id, r.platform] as const] : []))).values()];
  const sinPlataforma = cuenta(0);
  const activa = params.plat === 0 ? "Sin plataforma" : opciones.find((p) => p.id === params.plat)?.name;

  const alternarFlag = (f: FlagRol) =>
    onChange({ flags: params.flags.includes(f) ? params.flags.filter((x) => x !== f) : [...params.flags, f] });

  return (
    <div
      role="group"
      aria-label="Filtros"
      className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Chip activo={params.plat != null} menu aria-label="Filtrar por plataforma">
            {activa ?? "Plataforma"}
          </Chip>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 w-64 overflow-y-auto">
          <DropdownMenuRadioGroup
            value={params.plat == null ? "" : String(params.plat)}
            onValueChange={(v) => onChange({ plat: v === "" ? null : Number(v) })}
          >
            <DropdownMenuRadioItem value="" className="min-h-10">Todas las plataformas</DropdownMenuRadioItem>
            {opciones.map((p) => (
              <DropdownMenuRadioItem key={p.id} value={String(p.id)} className="min-h-10 justify-between gap-3">
                <span className="truncate">{p.name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{cuenta(p.id)}</span>
              </DropdownMenuRadioItem>
            ))}
            {sinPlataforma > 0 && (
              <DropdownMenuRadioItem value="0" className="min-h-10 justify-between gap-3">
                <span>Sin plataforma</span>
                <span className="text-xs text-muted-foreground tabular-nums">{sinPlataforma}</span>
              </DropdownMenuRadioItem>
            )}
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
