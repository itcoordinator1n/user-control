"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { StatusBadge } from "@/components/system";
import { cn } from "@/lib/utils";
import type { EventoAuditoria } from "../_lib/auditoria.api";
import { hrefEntidad } from "../_lib/navegacion";
import { estadoResultado, etiquetaModulo, fechaHoraCorta, fechaUTC, nombreActor } from "../_lib/formato";

export interface TablaEventosProps {
  items: EventoAuditoria[];
  seleccionadoId: string | null;
  onSeleccionar: (id: string) => void;
  /** La columna IP solo existe con AUDIT:ALL y si el backend la manda. */
  mostrarIp: boolean;
  className?: string;
}

/**
 * Tabla densa de escritorio con cabecera pegajosa. La tabla va en un contenedor
 * propio con scroll (no en el `Table` de shadcn) para que `sticky` funcione.
 */
export function TablaEventos({ items, seleccionadoId, onSeleccionar, mostrarIp, className }: TablaEventosProps) {
  return (
    <TooltipProvider delayDuration={300}>
      <div className={cn("relative max-h-[calc(100dvh-22rem)] min-h-[16rem] overflow-auto rounded-xl border bg-card", className)}>
        <table className="w-full caption-bottom text-sm">
          <TableHeader className="sticky top-0 z-10 bg-card shadow-[inset_0_-1px_0_hsl(var(--border))]">
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-10 whitespace-nowrap text-xs">Fecha</TableHead>
              <TableHead className="h-10 min-w-[11rem] text-xs">Actor</TableHead>
              <TableHead className="h-10 min-w-[12rem] text-xs">Acción</TableHead>
              <TableHead className="h-10 min-w-[16rem] text-xs">Entidad · resumen</TableHead>
              <TableHead className="h-10 text-xs">Resultado</TableHead>
              {mostrarIp && <TableHead className="h-10 text-xs">IP</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((e) => {
              const estado = estadoResultado(e.result);
              const sel = e.id === seleccionadoId;
              const href = hrefEntidad(e.entity.type, e.entity.id);
              const entidad = e.entity.label ?? (e.entity.type && e.entity.id ? `${e.entity.type} #${e.entity.id}` : null);
              return (
                <TableRow
                  key={e.id}
                  tabIndex={0}
                  aria-selected={sel}
                  onClick={() => onSeleccionar(e.id)}
                  onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); onSeleccionar(e.id); } }}
                  className={cn("cursor-pointer focus-visible:outline-none focus-visible:bg-accent", sel && "bg-primary/10 hover:bg-primary/15")}
                >
                  <TableCell className="whitespace-nowrap py-2 text-xs tabular-nums text-muted-foreground">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <time dateTime={e.ts} className="cursor-default">{fechaHoraCorta(e.ts)}</time>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="tabular-nums">{fechaUTC(e.ts)}</TooltipContent>
                    </Tooltip>
                  </TableCell>
                  <TableCell className="py-2">
                    <div className="truncate text-sm font-medium">{nombreActor(e.actor)}</div>
                    {e.actor.roles.length > 0 && (
                      <div className="truncate text-xs text-muted-foreground" title={e.actor.roles.join(", ")}>{e.actor.roles[0]}</div>
                    )}
                  </TableCell>
                  <TableCell className="py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary" className="font-normal">{etiquetaModulo(e.module)}</Badge>
                      <span className="text-sm">{e.actionLabel || e.action}</span>
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[28rem] py-2">
                    {entidad && (
                      href ? (
                        <Link
                          href={href}
                          onClick={(ev) => ev.stopPropagation()}
                          className="block truncate text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:underline"
                        >
                          {entidad}
                        </Link>
                      ) : (
                        <div className="truncate text-sm font-medium">{entidad}</div>
                      )
                    )}
                    {e.summary && <div className={cn("truncate text-xs text-muted-foreground", !entidad && "text-sm text-foreground")}>{e.summary}</div>}
                    {!entidad && !e.summary && <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="py-2"><StatusBadge tone={estado.tone}>{estado.label}</StatusBadge></TableCell>
                  {mostrarIp && (
                    <TableCell className="whitespace-nowrap py-2 text-xs tabular-nums text-muted-foreground">{e.ip ?? "—"}</TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </table>
      </div>
    </TooltipProvider>
  );
}
