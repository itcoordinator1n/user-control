"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Grid3X3, LayoutList, Plus, Shield, ShieldQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { EmptyState, ErrorState, ListSkeleton, RefreshButton, SearchField } from "@/components/system";
import { filtrarRoles, useCatalogoPermisos, useMatriz, useParamsRoles, useRoles } from "./_lib/roles.api";
import { usePermisosRoles } from "./_lib/permisos";
import { esEscritorio, rutas, useMediaQuery } from "./_lib/navegacion";
import { FilaRol } from "./_components/fila-rol";
import { FiltrosRoles } from "./_components/filtros-roles";
import { RolDetalle } from "./_components/rol-detalle";
import { RolDatosDialog } from "./_components/rol-datos-form";
import { MatrizRoles } from "./_components/matriz-roles";

// `useSearchParams` exige un límite de Suspense para el prerender
export default function RolesPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <RolesContenido />
    </Suspense>
  );
}

function RolesContenido() {
  const router = useRouter();
  const { params, setParams, limpiar, hayFiltros, idSeleccionado, vista } = useParamsRoles();
  const permisos = usePermisosRoles();
  const { data: roles, isLoading, isFetching, isError, error, refetch } = useRoles();
  const { data: catalogo } = useCatalogoPermisos();
  const esXl = useMediaQuery("(min-width: 1280px)");
  const mostrarMatriz = vista === "matriz" && esXl;
  const matriz = useMatriz(mostrarMatriz);
  const [altaAbierta, setAltaAbierta] = useState(false);

  const items = useMemo(() => filtrarRoles(roles ?? [], params), [roles, params]);
  const total = roles?.length ?? 0;

  // Cambiar de rol vuelve a la pestaña Permisos
  const seleccionar = (id: number | null) => setParams({}, { id: id == null ? null : String(id), tab: null });
  const nuevo = () => (esEscritorio() ? setAltaAbierta(true) : router.push(rutas.nuevo));

  const resumen = isLoading
    ? "Cargando…"
    : hayFiltros
      ? `${items.length} de ${total} ${total === 1 ? "rol" : "roles"}`
      : `${total} ${total === 1 ? "rol" : "roles"}`;

  const vacio = (
    <EmptyState
      icon={ShieldQuestion}
      title={hayFiltros ? "Ningún rol coincide" : "Todavía no hay roles"}
      description={hayFiltros ? "Prueba con otro texto o quita algún filtro." : undefined}
      action={
        hayFiltros ? (
          <Button variant="outline" size="touch" onClick={limpiar}>Limpiar filtros</Button>
        ) : permisos.crear ? (
          <Button size="touch" onClick={nuevo}><Plus aria-hidden="true" /> Nuevo rol</Button>
        ) : undefined
      }
    />
  );

  const lista = (
    <ul role="list" aria-label="Roles" className="divide-y overflow-hidden rounded-xl border bg-card text-card-foreground">
      {items.map((r) => (
        <FilaRol key={r.id} rol={r} seleccionado={r.id === idSeleccionado} onSeleccionar={seleccionar} />
      ))}
    </ul>
  );

  const panelDetalle = idSeleccionado ? (
    <RolDetalle key={idSeleccionado} id={idSeleccionado} permisos={permisos} enPanel onEliminado={() => seleccionar(null)} />
  ) : (
    <EmptyState icon={Shield} title="Selecciona un rol" description="Sus permisos y usuarios aparecerán aquí." className="h-full min-h-[24rem]" />
  );

  return (
    <div className="space-y-4">
      {/* Búsqueda y acciones */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <SearchField
          className="min-w-0 flex-1"
          value={params.q}
          onChange={(q) => setParams({ q })}
          placeholder="Buscar por nombre, descripción o plataforma"
          loading={isFetching && !isLoading}
        />
        <div className="flex items-center gap-2">
          <p aria-live="polite" className="mr-auto text-xs text-muted-foreground tabular-nums lg:hidden">{resumen}</p>
          <RefreshButton onClick={() => void refetch()} loading={isFetching} />
          {/* Matriz roles × permisos solo en xl */}
          <ToggleGroup
            type="single"
            value={vista}
            onValueChange={(v) => v && setParams({}, { vista: v === "matriz" ? "matriz" : null })}
            aria-label="Vista"
            className="hidden xl:inline-flex"
          >
            <ToggleGroupItem value="lista" aria-label="Lista y detalle" className="h-9 w-9"><LayoutList /></ToggleGroupItem>
            <ToggleGroupItem value="matriz" aria-label="Matriz de permisos" className="h-9 w-9"><Grid3X3 /></ToggleGroupItem>
          </ToggleGroup>
          {permisos.crear && (
            <Button size="touch" onClick={nuevo}>
              <Plus aria-hidden="true" /> Nuevo rol
            </Button>
          )}
        </div>
      </div>

      <FiltrosRoles params={params} onChange={(c) => setParams(c)} plataformas={catalogo?.platforms} roles={roles} />

      <p aria-live="polite" className="hidden text-xs text-muted-foreground tabular-nums lg:block">{resumen}</p>

      {/* Contenido */}
      {isLoading && !roles ? (
        <ListSkeleton rows={8} />
      ) : isError ? (
        <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => void refetch()} />
      ) : mostrarMatriz ? (
        matriz.isLoading || !catalogo ? (
          <ListSkeleton rows={10} />
        ) : matriz.isError || !matriz.data ? (
          <ErrorState message={matriz.error instanceof Error ? matriz.error.message : undefined} onRetry={() => void matriz.refetch()} />
        ) : (
          <MatrizRoles
            matriz={matriz.data}
            catalogo={catalogo}
            onSeleccionarRol={(id) => setParams({}, { vista: null, id: String(id), tab: null })}
          />
        )
      ) : (
        // Móvil/tablet: lista a ancho completo. Escritorio: split view lista | detalle
        <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
          <div className="space-y-4">
            {items.length === 0 ? vacio : (
              <ScrollArea className="lg:h-[calc(100dvh-20rem)] lg:min-h-[20rem]">
                <div className="lg:pr-3">{lista}</div>
              </ScrollArea>
            )}
          </div>
          <div className="hidden lg:block">{panelDetalle}</div>
        </div>
      )}

      <RolDatosDialog
        open={altaAbierta}
        onOpenChange={setAltaAbierta}
        modo="alta"
        onExito={(id) => seleccionar(id)}
      />
    </div>
  );
}
