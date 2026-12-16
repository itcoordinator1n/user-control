"use client";

import Link from "next/link";
import { ChevronRight, History } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState, GroupedList } from "@/components/system";
import { cn } from "@/lib/utils";
import { ErrorAuditoria, useCronologiaEntidad } from "../_lib/auditoria.api";
import { rutas } from "../_lib/navegacion";
import { estadoResultado, fechaRelativa, nombreActor, tituloEvento } from "../_lib/formato";

export interface CronologiaEntidadProps {
  /** Tipo de entidad del contrato (`usuario`, `rol`, `solicitud`…). */
  type: string;
  id: string | number | null | undefined;
  /** Eventos visibles antes del enlace "Ver todo" (5 por defecto). */
  limite?: number;
  /** Título del grupo; sin él se pinta solo la tarjeta. */
  titulo?: string;
  className?: string;
}

/**
 * Línea de tiempo compacta de una entidad, reutilizable en las fichas de
 * Usuarios y Roles. Si el backend de fase 4 no está desplegado (404 sin código)
 * muestra el estado vacío "Disponible con la auditoría nueva".
 */
export function CronologiaEntidad({ type, id, limite = 5, titulo, className }: CronologiaEntidadProps) {
  const { data, isLoading, isError, error, refetch } = useCronologiaEntidad(type, id);
  const sinBackend = isError && error instanceof ErrorAuditoria && error.code === "SIN_BACKEND";

  const envoltura = (contenido: React.ReactNode) =>
    titulo ? <GroupedList title={titulo} className={className}>{contenido}</GroupedList> : (
      <div className={cn("overflow-hidden rounded-xl border bg-card text-card-foreground", className)}>
        <ul role="list" className="divide-y">{contenido}</ul>
      </div>
    );

  if (isLoading) {
    return envoltura(
      <li className="space-y-3 p-4" aria-busy="true">
        {Array.from({ length: Math.min(limite, 3) }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-2.5 w-2.5 rounded-full" />
            <div className="flex-1 space-y-1.5"><Skeleton className="h-3.5 w-3/4" /><Skeleton className="h-3 w-1/3" /></div>
          </div>
        ))}
      </li>,
    );
  }

  if (sinBackend) {
    return envoltura(
      <li className="p-3">
        <EmptyState icon={History} title="Disponible con la auditoría nueva" className="border-0 py-8" />
      </li>,
    );
  }

  if (isError) {
    return envoltura(
      <li className="p-3">
        <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => void refetch()} className="border-0 bg-transparent py-6" />
      </li>,
    );
  }

  const eventos = data ?? [];
  if (eventos.length === 0) {
    return envoltura(
      <li className="p-3">
        <EmptyState icon={History} title="Sin actividad registrada" className="border-0 py-8" />
      </li>,
    );
  }

  const visibles = eventos.slice(0, limite);
  const hayMas = eventos.length > visibles.length;

  return envoltura(
    <>
      {visibles.map((e) => {
        const estado = estadoResultado(e.result);
        return (
          <li key={e.id}>
            <Link
              href={rutas.detalle(e.id)}
              className="flex min-h-14 items-center gap-3 px-4 py-2 transition-colors hover:bg-accent/60 active:bg-accent focus-visible:outline-none focus-visible:bg-accent"
            >
              <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", estado.punto)} aria-hidden="true" />
              <span className="sr-only">{estado.label}</span>
              <div className="min-w-0 flex-1">
                <div className="line-clamp-2 text-sm">{tituloEvento(e)}</div>
                <div className="truncate text-xs text-muted-foreground tabular-nums">
                  {fechaRelativa(e.ts)} · {nombreActor(e.actor)}
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
      <li>
        <Link
          href={id != null ? rutas.entidad(type, id) : rutas.lista}
          className="flex min-h-11 items-center justify-center gap-1 px-4 text-sm font-medium text-primary transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:bg-accent"
        >
          {hayMas ? `Ver todo (${eventos.length})` : "Ver en Auditoría"}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </li>
    </>,
  );
}
