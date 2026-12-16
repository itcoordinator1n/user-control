"use client";

import { Suspense, useMemo } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText, Loader2, ScrollText, ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState, ErrorState, ListSkeleton, RefreshButton, SearchField } from "@/components/system";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import {
  useAccionesCatalogo,
  useEventos,
  useExportar,
  useParamsAuditoria,
  type EventoAuditoria,
  type FormatoExportacion,
} from "./_lib/auditoria.api";
import { usePermisosAuditoria } from "./_lib/permisos";
import { claveDia, etiquetaDia, nombreActor } from "./_lib/formato";
import { FiltrosAuditoria } from "./_components/filtros-auditoria";
import { FilaEvento } from "./_components/fila-evento";
import { TablaEventos } from "./_components/tabla-eventos";
import { EventoDetalle } from "./_components/evento-detalle";

// `useSearchParams` exige un límite de Suspense para el prerender
export default function AuditoriaPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <AuditoriaContenido />
    </Suspense>
  );
}

function CargarMas({ visible, cargando, onClick }: { visible: boolean; cargando: boolean; onClick: () => void }) {
  if (!visible) return null;
  return (
    <div className="flex justify-center">
      <Button type="button" variant="outline" size="touch" onClick={onClick} disabled={cargando} className="w-full sm:w-auto">
        {cargando ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
        {cargando ? "Cargando…" : "Cargar más"}
      </Button>
    </div>
  );
}

function AuditoriaContenido() {
  const { params, setParams, limpiar, hayFiltros, idSeleccionado } = useParamsAuditoria();
  const permisos = usePermisosAuditoria();
  const { toast } = useToast();
  const consulta = useEventos(params, permisos.ver);
  const { data, isLoading, isFetching, isFetchingNextPage, hasNextPage, fetchNextPage, isError, error, refetch } = consulta;
  const { data: acciones } = useAccionesCatalogo(permisos.ver);
  const exportar = useExportar();

  const items = useMemo(() => data?.pages.flatMap((p) => p.items) ?? [], [data]);
  const total = data?.pages[0]?.total ?? items.length;
  const legado = Boolean(data?.pages[0]?.legado);
  const mostrarIp = permisos.verIp && items.some((e) => e.ip != null);

  // Nombre del actor filtrado, si aparece en lo cargado (evita otra petición)
  const nombreActorSel = useMemo(() => {
    if (!params.actor || !/^\d+$/.test(params.actor)) return null;
    const e = items.find((x) => x.actor.type === "user" && String(x.actor.id) === params.actor);
    return e ? nombreActor(e.actor) : null;
  }, [items, params.actor]);

  // Móvil: cronología agrupada por día civil de Tegucigalpa
  const grupos = useMemo(() => {
    const mapa = new Map<string, EventoAuditoria[]>();
    for (const e of items) {
      const k = claveDia(e.ts);
      mapa.set(k, [...(mapa.get(k) ?? []), e]);
    }
    return [...mapa.entries()];
  }, [items]);

  const seleccionar = (id: string | null) => setParams({}, { id });

  const descargar = async (format: FormatoExportacion) => {
    try {
      const nombre = await exportar.mutateAsync({ params, format });
      toast.success(`Descargado ${nombre}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo exportar");
    }
  };

  const resumen = isLoading
    ? "Cargando…"
    : `${total} ${total === 1 ? "evento" : "eventos"}${hayFiltros ? " con estos filtros" : " en los últimos 7 días"}${items.length < total ? ` · ${items.length} cargados` : ""}`;

  if (!permisos.ver) {
    return (
      <EmptyState
        icon={ShieldOff}
        title="Tu rol no puede ver la auditoría"
        description="Hace falta el permiso AUDIT:ALL o AUDIT:AREA."
      />
    );
  }

  const vacio = (
    <EmptyState
      icon={ScrollText}
      title="Sin eventos en este período"
      description={hayFiltros ? "Prueba a ampliar el rango o quitar algún filtro." : undefined}
      action={
        <div className="flex flex-wrap justify-center gap-2">
          {params.rango !== "30d" && params.rango !== "todo" && (
            <Button variant="outline" size="touch" onClick={() => setParams({ rango: "30d", desde: null, hasta: null })}>
              Ampliar a 30 días
            </Button>
          )}
          {hayFiltros && <Button variant="ghost" size="touch" onClick={limpiar}>Limpiar filtros</Button>}
        </div>
      }
    />
  );

  const cargarMas = (
    <CargarMas visible={Boolean(hasNextPage)} cargando={isFetchingNextPage} onClick={() => void fetchNextPage()} />
  );

  return (
    <div className="space-y-4">
      {/* Búsqueda y acciones */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <SearchField
          className="min-w-0 flex-1"
          value={params.q}
          onChange={(q) => setParams({ q })}
          placeholder="Buscar en resumen, actor o entidad"
          loading={isFetching && !isLoading && !isFetchingNextPage}
        />
        <div className="flex items-center gap-2">
          <p aria-live="polite" className="mr-auto text-xs text-muted-foreground tabular-nums lg:hidden">{resumen}</p>
          <RefreshButton onClick={() => void refetch()} loading={isFetching && !isFetchingNextPage} />
          {permisos.exportar && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="touch" disabled={exportar.isPending}>
                  {exportar.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
                  Exportar <ChevronDown className="opacity-70" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem className="min-h-11 gap-3" onClick={() => void descargar("xlsx")}>
                  <FileSpreadsheet className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span><span className="block">Excel (.xlsx)</span><span className="block text-xs text-muted-foreground">Con los filtros actuales</span></span>
                </DropdownMenuItem>
                <DropdownMenuItem className="min-h-11 gap-3" onClick={() => void descargar("csv")}>
                  <FileText className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span><span className="block">CSV</span><span className="block text-xs text-muted-foreground">Texto plano separado por comas</span></span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      <FiltrosAuditoria params={params} onChange={(c) => setParams(c)} acciones={acciones} permisos={permisos} nombreActor={nombreActorSel} />

      <div className="hidden items-center justify-between gap-3 lg:flex">
        <p aria-live="polite" className="text-xs text-muted-foreground tabular-nums">{resumen}</p>
        {hayFiltros && (
          <Button type="button" variant="ghost" size="sm" onClick={limpiar}>Limpiar filtros</Button>
        )}
      </div>

      {legado && (
        <p role="note" className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
          Mostrando el registro legado (sincronizaciones del reloj). La auditoría completa llega con el backend de la fase 4.
        </p>
      )}

      {/* Contenido */}
      {isLoading && !data ? (
        <ListSkeleton rows={8} />
      ) : isError ? (
        <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => void refetch()} />
      ) : items.length === 0 ? (
        vacio
      ) : (
        <>
          {/* Móvil/tablet: cronología por día */}
          <div className="space-y-6 lg:hidden">
            {grupos.map(([dia, eventos]) => (
              <section key={dia} className="space-y-2" aria-label={etiquetaDia(dia)}>
                <h3 className="px-4 text-xs font-medium uppercase tracking-wide text-muted-foreground sm:px-1">{etiquetaDia(dia)}</h3>
                <div className="overflow-hidden rounded-xl border bg-card text-card-foreground">
                  <ul role="list" className="divide-y">
                    {eventos.map((e) => (
                      <FilaEvento key={e.id} evento={e} seleccionado={e.id === idSeleccionado} onSeleccionar={seleccionar} />
                    ))}
                  </ul>
                </div>
              </section>
            ))}
            {cargarMas}
          </div>

          {/* Escritorio: tabla densa | panel de detalle */}
          <div className={cn("hidden lg:grid lg:items-start lg:gap-6", idSeleccionado ? "lg:grid-cols-[minmax(0,1fr)_24rem]" : "lg:grid-cols-1")}>
            <div className="min-w-0 space-y-4">
              <TablaEventos items={items} seleccionadoId={idSeleccionado} onSeleccionar={seleccionar} mostrarIp={mostrarIp} />
              {cargarMas}
            </div>
            {idSeleccionado && (
              <aside aria-label="Detalle del evento" className="lg:sticky lg:top-28 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto lg:pr-1">
                <EventoDetalle key={idSeleccionado} id={idSeleccionado} enPanel onCerrar={() => seleccionar(null)} />
              </aside>
            )}
          </div>
        </>
      )}
    </div>
  );
}
