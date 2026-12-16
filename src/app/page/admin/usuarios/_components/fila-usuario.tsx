"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { ChevronRight } from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/system";
import { cn } from "@/lib/utils";
import type { Usuario } from "../_lib/usuarios.api";
import { esEscritorio, rutas } from "../_lib/navegacion";
import { nombrePropio, telefonoBonito } from "../_lib/formato";
import { AvatarUsuario } from "./avatar-usuario";

/** Estado visible: Inactivo gana a Clave pendiente. */
export function estadoUsuario(u: Usuario): { tone: StatusTone; label: string } {
  if (!u.active) return { tone: "neutral", label: "Inactivo" };
  if (u.passwordPending) return { tone: "warn", label: "Clave pendiente" };
  return { tone: "ok", label: "Activo" };
}

export interface FilaUsuarioProps {
  usuario: Usuario;
  seleccionado?: boolean;
  /** En `lg+` se llama en vez de navegar (split view). */
  onSeleccionar?: (id: number) => void;
}

/** Fila de 56px: avatar, nombre, `usuario · área · teléfono`, estado y chevron. */
export function FilaUsuario({ usuario: u, seleccionado = false, onSeleccionar }: FilaUsuarioProps) {
  const estado = estadoUsuario(u);
  const segunda = [u.username, u.area?.name, telefonoBonito(u.phone)].filter(Boolean).join(" · ");

  const alClic = (e: MouseEvent<HTMLAnchorElement>) => {
    // Clic normal en escritorio → panel derecho; con modificadores o en móvil → navegación real
    if (onSeleccionar && esEscritorio() && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
      e.preventDefault();
      onSeleccionar(u.id);
    }
  };

  return (
    <li>
      <Link
        href={rutas.detalle(u.id)}
        onClick={alClic}
        aria-current={seleccionado ? "true" : undefined}
        className={cn(
          "flex min-h-14 items-center gap-3 px-4 py-2 transition-colors",
          "hover:bg-accent/60 active:bg-accent focus-visible:outline-none focus-visible:bg-accent",
          seleccionado && "bg-primary/10 hover:bg-primary/15",
        )}
      >
        <AvatarUsuario nombre={u.name} area={u.area?.name} size="md" />
        <div className="min-w-0 flex-1">
          <div className={cn("truncate text-sm font-medium", !u.active && "text-muted-foreground")}>
            {nombrePropio(u.name)}
          </div>
          <div className="truncate text-xs text-muted-foreground tabular-nums">{segunda}</div>
        </div>
        <StatusBadge tone={estado.tone}>{estado.label}</StatusBadge>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70 lg:hidden" aria-hidden="true" />
      </Link>
    </li>
  );
}
