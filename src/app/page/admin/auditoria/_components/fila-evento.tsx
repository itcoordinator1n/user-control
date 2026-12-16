"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { EventoAuditoria } from "../_lib/auditoria.api";
import { esEscritorio, rutas } from "../_lib/navegacion";
import { estadoResultado, etiquetaModulo, horaCorta, nombreActor, tituloEvento } from "../_lib/formato";

export interface FilaEventoProps {
  evento: EventoAuditoria;
  seleccionado?: boolean;
  /** En `lg+` se llama en vez de navegar (panel derecho). */
  onSeleccionar?: (id: string) => void;
}

/** Fila de la cronología móvil: punto por resultado, resumen, `HH:mm · actor · rol`, badge de módulo. */
export function FilaEvento({ evento: e, seleccionado = false, onSeleccionar }: FilaEventoProps) {
  const estado = estadoResultado(e.result);
  const segunda = [horaCorta(e.ts), nombreActor(e.actor), e.actor.roles[0]].filter(Boolean).join(" · ");

  const alClic = (ev: MouseEvent<HTMLAnchorElement>) => {
    if (onSeleccionar && esEscritorio() && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && ev.button === 0) {
      ev.preventDefault();
      onSeleccionar(e.id);
    }
  };

  return (
    <li>
      <Link
        href={rutas.detalle(e.id)}
        onClick={alClic}
        aria-current={seleccionado ? "true" : undefined}
        className={cn(
          "flex min-h-14 items-center gap-3 px-4 py-2 transition-colors",
          "hover:bg-accent/60 active:bg-accent focus-visible:outline-none focus-visible:bg-accent",
          seleccionado && "bg-primary/10 hover:bg-primary/15",
        )}
      >
        <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", estado.punto)} aria-hidden="true" />
        <span className="sr-only">{estado.label}</span>
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-sm font-medium">{tituloEvento(e)}</div>
          <div className="truncate text-xs text-muted-foreground tabular-nums">{segunda}</div>
        </div>
        <Badge variant="secondary" className="shrink-0 font-normal">{etiquetaModulo(e.module)}</Badge>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70 lg:hidden" aria-hidden="true" />
      </Link>
    </li>
  );
}
