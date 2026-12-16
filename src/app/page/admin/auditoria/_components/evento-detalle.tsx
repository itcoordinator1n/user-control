"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Box,
  Building2,
  Copy,
  Globe,
  Hash,
  History,
  Laptop,
  Minus,
  Monitor,
  Plus,
  Route,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState, GroupedList, GroupedListItem, StatusBadge } from "@/components/system";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import { useEvento, type CambiosEvento } from "../_lib/auditoria.api";
import { hrefEntidad, rutas } from "../_lib/navegacion";
import {
  CAMPOS_LISTA,
  elementosLista,
  estadoResultado,
  etiquetaModulo,
  etiquetaPlataforma,
  etiquetaTipoActor,
  fechaCompleta,
  fechaUTC,
  navegadorCorto,
  nombreActor,
  nombreCampo,
  valorMostrable,
} from "../_lib/formato";

export interface EventoDetalleProps {
  id: string;
  /** `true` cuando vive en el panel derecho del split view (botón cerrar en vez de atrás). */
  enPanel?: boolean;
  onCerrar?: () => void;
}

// ───────────────────────── Cambios ─────────────────────────

function DiffLista({ antes, despues }: { antes: unknown; despues: unknown }) {
  const a = elementosLista(antes);
  const d = elementosLista(despues);
  const quitados = a.filter((x) => !d.includes(x));
  const anadidos = d.filter((x) => !a.includes(x));
  if (quitados.length === 0 && anadidos.length === 0) return <span className="text-muted-foreground">Sin cambios</span>;
  return (
    <ul className="flex flex-wrap gap-1" aria-label="Elementos añadidos y quitados">
      {anadidos.map((x) => (
        <li key={`+${x}`} className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
          <Plus className="h-3 w-3" aria-hidden="true" /><span className="sr-only">Añadido:</span>{x}
        </li>
      ))}
      {quitados.map((x) => (
        <li key={`-${x}`} className="inline-flex items-center gap-0.5 rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800 dark:bg-red-950/60 dark:text-red-200">
          <Minus className="h-3 w-3" aria-hidden="true" /><span className="sr-only">Quitado:</span>{x}
        </li>
      ))}
    </ul>
  );
}

function TablaCambios({ changes }: { changes: CambiosEvento }) {
  const filas = Object.entries(changes);
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th scope="col" className="px-3 py-2 font-medium">Campo</th>
            <th scope="col" className="px-3 py-2 font-medium">Antes</th>
            <th scope="col" className="px-3 py-2 font-medium">Después</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {filas.map(([campo, cambio]) => {
            const esLista = CAMPOS_LISTA.has(campo) || Array.isArray(cambio?.from) || Array.isArray(cambio?.to);
            return (
              <tr key={campo} className="align-top">
                <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-medium">{nombreCampo(campo)}</th>
                {esLista ? (
                  <td colSpan={2} className="px-3 py-2"><DiffLista antes={cambio?.from} despues={cambio?.to} /></td>
                ) : (
                  <>
                    <td className="px-3 py-2 text-muted-foreground line-through decoration-muted-foreground/60 break-words">{valorMostrable(cambio?.from)}</td>
                    <td className="px-3 py-2 break-words">{valorMostrable(cambio?.to)}</td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ───────────────────────── Detalle ─────────────────────────

export function EventoDetalle({ id, enPanel = false, onCerrar }: EventoDetalleProps) {
  const { data: e, isLoading, isError, error, refetch, isPlaceholderData } = useEvento(id);
  const { toast } = useToast();

  if (isLoading && !e) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="space-y-2">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
      </div>
    );
  }
  if (isError || !e) {
    return <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => void refetch()} />;
  }

  const estado = estadoResultado(e.result);
  const hrefActor = e.actor.type === "user" ? hrefEntidad("usuario", e.actor.id) : null;
  const hrefEnt = hrefEntidad(e.entity.type, e.entity.id);
  const etiquetaEntidad = e.entity.label ?? (e.entity.type && e.entity.id ? `${e.entity.type} #${e.entity.id}` : null);
  const cambios = e.changes && Object.keys(e.changes).length > 0 ? e.changes : null;

  const copiar = async (texto: string, que: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success(`${que} copiado`);
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  return (
    <div className={cn("space-y-6", !enPanel && "pb-6", isPlaceholderData && "opacity-90")}>
      {!enPanel ? (
        <Button asChild variant="ghost" size="touch" className="-ml-3 lg:hidden">
          <Link href={rutas.lista}><ArrowLeft aria-hidden="true" /> Auditoría</Link>
        </Button>
      ) : onCerrar ? (
        <div className="flex justify-end">
          <Button type="button" variant="ghost" size="icon-touch" aria-label="Cerrar detalle" onClick={onCerrar} className="-mr-2 -mt-2">
            <X aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      {/* Cabecera */}
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="font-normal">{etiquetaModulo(e.module)}</Badge>
          <StatusBadge tone={estado.tone}>{estado.label}</StatusBadge>
          {e.statusCode != null && <span className="text-xs text-muted-foreground tabular-nums">HTTP {e.statusCode}</span>}
        </div>
        <h2 className="text-xl font-semibold tracking-tight">{e.actionLabel || e.action}</h2>
        {e.summary && <p className="text-sm text-muted-foreground">{e.summary}</p>}
        <p className="text-sm tabular-nums first-letter:uppercase">{fechaCompleta(e.ts)}</p>
        <p className="text-xs text-muted-foreground tabular-nums">{fechaUTC(e.ts)}</p>
      </header>

      <GroupedList title="Quién">
        <GroupedListItem
          icon={UserRound}
          label={nombreActor(e.actor)}
          value={etiquetaTipoActor(e.actor.type)}
          {...(hrefActor ? { href: hrefActor } : {})}
        />
        {e.actor.roles.length > 0 && (
          <GroupedListItem icon={ShieldCheck} label="Rol en ese momento" value={e.actor.roles.join(", ")} />
        )}
        {e.actor.area && <GroupedListItem icon={Building2} label="Área" value={e.actor.area} />}
        <GroupedListItem icon={Monitor} label="Plataforma" value={etiquetaPlataforma(e.platform)} />
        {e.ip !== undefined && (
          <GroupedListItem icon={Globe} label="IP" value={<span className="tabular-nums">{e.ip ?? "—"}</span>} />
        )}
        {e.userAgent && (
          <GroupedListItem icon={Laptop} label="Navegador" value={<span title={e.userAgent}>{navegadorCorto(e.userAgent)}</span>} />
        )}
        {e.requestId && (
          <GroupedListItem
            icon={Hash}
            label="Id de petición"
            value={<span className="font-mono text-xs">{e.requestId}</span>}
            trailing={
              <Button type="button" variant="ghost" size="icon-touch" aria-label="Copiar id de petición" onClick={() => copiar(e.requestId!, "Id")}>
                <Copy aria-hidden="true" />
              </Button>
            }
          />
        )}
      </GroupedList>

      <GroupedList title="Sobre qué">
        {etiquetaEntidad ? (
          <GroupedListItem
            icon={Box}
            label={etiquetaEntidad}
            value={e.entity.type ? `${e.entity.type}${e.entity.id ? ` #${e.entity.id}` : ""}` : undefined}
            {...(hrefEnt ? { href: hrefEnt } : {})}
          />
        ) : (
          <GroupedListItem icon={Box} label="Sin entidad asociada" />
        )}
        {e.subjectId != null && (
          <GroupedListItem
            icon={UserRound}
            label="Empleado afectado"
            value={e.subjectName ?? `Empleado #${e.subjectId}`}
            href={hrefEntidad("usuario", e.subjectId)!}
          />
        )}
        {e.route && (
          <GroupedListItem icon={Route} label="Ruta" value={<span className="font-mono text-xs">{e.route}</span>} className="min-h-11" />
        )}
      </GroupedList>

      {cambios && (
        <section className="space-y-2">
          <h3 className="px-4 text-xs font-medium uppercase tracking-wide text-muted-foreground sm:px-1">Cambios</h3>
          <TablaCambios changes={cambios} />
        </section>
      )}

      {e.entity.type && e.entity.id && (
        <Button asChild variant="outline" size="touch" className="w-full">
          <Link href={rutas.entidad(e.entity.type, e.entity.id)}>
            <History aria-hidden="true" /> Ver historial de esta entidad
          </Link>
        </Button>
      )}
    </div>
  );
}
