"use client";

import { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutList, Table2, UserPlus, UserRoundSearch, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SmartPagination } from "@/components/smart-pagination";
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
  RefreshButton,
  ResponsiveDialog,
  SearchField,
} from "@/components/system";
import {
  useCatalogosUsuario,
  useParamsUsuarios,
  useUsuarios,
  type ScopeBusqueda,
  type Usuario,
  type UsuariosParams,
} from "./_lib/usuarios.api";
import { usePermisosUsuarios } from "./_lib/permisos";
import { esEscritorio, rutas, useMediaQuery } from "./_lib/navegacion";
import { nombrePropio } from "./_lib/formato";
import { FilaUsuario } from "./_components/fila-usuario";
import { FiltrosUsuarios } from "./_components/filtros-usuarios";
import { TablaUsuarios } from "./_components/tabla-usuarios";
import { UsuarioDetalle } from "./_components/usuario-detalle";
import { UsuarioFormDialog } from "./_components/usuario-form";

const SCOPES: { value: ScopeBusqueda; label: string }[] = [
  { value: "all", label: "Todo" },
  { value: "name", label: "Nombre" },
  { value: "username", label: "Usuario" },
  { value: "phone", label: "Teléfono" },
  { value: "email", label: "Correo" },
];

// `useSearchParams` exige un límite de Suspense para el prerender
export default function UsuariosPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <UsuariosContenido />
    </Suspense>
  );
}

function Paginacion({
  total, params, onPage, onLimit,
}: { total: number; params: UsuariosParams; onPage: (p: number) => void; onLimit: (l: UsuariosParams["limit"]) => void }) {
  const paginas = Math.max(1, Math.ceil(total / params.limit));
  const desde = total === 0 ? 0 : (params.page - 1) * params.limit + 1;
  const hasta = Math.min(params.page * params.limit, total);
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center justify-between gap-3 sm:justify-start">
        <p className="text-xs text-muted-foreground tabular-nums">
          {desde}–{hasta} de {total}
        </p>
        <Select value={String(params.limit)} onValueChange={(v) => onLimit(Number(v) as UsuariosParams["limit"])}>
          <SelectTrigger className="h-9 w-[7.5rem] text-xs" aria-label="Usuarios por página">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[25, 50, 100].map((n) => (
              <SelectItem key={n} value={String(n)}>{n} por página</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {paginas > 1 && <SmartPagination currentPage={params.page} totalPages={paginas} onPageChange={onPage} />}
    </div>
  );
}

function UsuariosContenido() {
  const router = useRouter();
  const { params, setParams, limpiar, hayFiltros, idSeleccionado, vista } = useParamsUsuarios();
  const permisos = usePermisosUsuarios();
  const { data, isLoading, isFetching, isError, error, refetch } = useUsuarios(params);
  const { data: catalogos } = useCatalogosUsuario();
  const esXl = useMediaQuery("(min-width: 1280px)");
  const [dialogo, setDialogo] = useState<{ modo: "alta" | "edicion"; usuario?: Usuario } | null>(null);

  const seleccionar = (id: number | null) => setParams({}, { id: id == null ? null : String(id) });
  const nuevo = () => (esEscritorio() ? setDialogo({ modo: "alta" }) : router.push(rutas.nuevo));
  const editar = (u: Usuario) => (esEscritorio() ? setDialogo({ modo: "edicion", usuario: u }) : router.push(rutas.editar(u.id)));

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const mostrarTabla = vista === "tabla" && esXl;

  const resumen = isLoading
    ? "Cargando…"
    : `${total} ${total === 1 ? "usuario" : "usuarios"}${hayFiltros ? " con estos filtros" : ""}`;

  const vacio = (
    <EmptyState
      icon={UserRoundSearch}
      title={hayFiltros ? "Nadie coincide con la búsqueda" : "Todavía no hay usuarios"}
      description={hayFiltros ? "Prueba con otro texto o quita algún filtro." : undefined}
      action={
        hayFiltros ? (
          <Button variant="outline" size="touch" onClick={limpiar}>Limpiar filtros</Button>
        ) : permisos.crear ? (
          <Button size="touch" onClick={nuevo}><UserPlus aria-hidden="true" /> Nuevo usuario</Button>
        ) : undefined
      }
    />
  );

  const lista = (
    <ul role="list" aria-label="Usuarios" className="divide-y overflow-hidden rounded-xl border bg-card text-card-foreground">
      {items.map((u) => (
        <FilaUsuario key={u.id} usuario={u} seleccionado={u.id === idSeleccionado} onSeleccionar={seleccionar} />
      ))}
    </ul>
  );

  const paginacion = (
    <Paginacion total={total} params={params} onPage={(p) => setParams({ page: p })} onLimit={(l) => setParams({ limit: l })} />
  );

  const panelDetalle = idSeleccionado ? (
    <UsuarioDetalle key={idSeleccionado} id={idSeleccionado} permisos={permisos} enPanel onEditar={editar} onVerUsuario={seleccionar} />
  ) : (
    <EmptyState icon={Users} title="Selecciona un usuario" description="Su ficha aparecerá aquí." className="h-full min-h-[24rem]" />
  );

  return (
    <div className="space-y-4">
      {/* Búsqueda y acciones */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <SearchField
          className="min-w-0 flex-1"
          value={params.q}
          onChange={(q) => setParams({ q })}
          placeholder="Buscar por nombre, usuario, teléfono o correo"
          scopes={SCOPES}
          scope={params.scope}
          onScopeChange={(s) => setParams({ scope: s as ScopeBusqueda })}
          loading={isFetching && !isLoading}
        />
        <div className="flex items-center gap-2">
          <p aria-live="polite" className="mr-auto text-xs text-muted-foreground tabular-nums lg:hidden">{resumen}</p>
          <RefreshButton onClick={() => void refetch()} loading={isFetching} />
          {/* Tabla densa solo en xl */}
          <ToggleGroup
            type="single"
            value={vista}
            onValueChange={(v) => v && setParams({}, { vista: v === "tabla" ? "tabla" : null })}
            aria-label="Vista"
            className="hidden xl:inline-flex"
          >
            <ToggleGroupItem value="dividida" aria-label="Lista y ficha" className="h-9 w-9"><LayoutList /></ToggleGroupItem>
            <ToggleGroupItem value="tabla" aria-label="Tabla" className="h-9 w-9"><Table2 /></ToggleGroupItem>
          </ToggleGroup>
          {permisos.crear && (
            <Button size="touch" onClick={nuevo}>
              <UserPlus aria-hidden="true" /> Nuevo usuario
            </Button>
          )}
        </div>
      </div>

      <FiltrosUsuarios params={params} onChange={(c) => setParams(c)} facetas={data?.facets} catalogos={catalogos} />

      <p aria-live="polite" className="hidden text-xs text-muted-foreground tabular-nums lg:block">{resumen}</p>

      {/* Contenido */}
      {isLoading && !data ? (
        <ListSkeleton rows={8} />
      ) : isError ? (
        <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => void refetch()} />
      ) : mostrarTabla ? (
        <div className="space-y-4">
          {items.length === 0 ? vacio : (
            <TablaUsuarios
              items={items}
              seleccionadoId={idSeleccionado}
              onSeleccionar={seleccionar}
              sort={params.sort}
              dir={params.dir}
              onSort={(sort, dir) => setParams({ sort, dir })}
            />
          )}
          {paginacion}
          {/* En tabla, la ficha se abre encima sin perder la selección */}
          <ResponsiveDialog
            open={idSeleccionado != null}
            onOpenChange={(v) => { if (!v) seleccionar(null); }}
            size="lg"
            title={items.find((u) => u.id === idSeleccionado) ? nombrePropio(items.find((u) => u.id === idSeleccionado)!.name) : "Ficha"}
          >
            {idSeleccionado != null && (
              <div className="pb-4">
                <UsuarioDetalle key={idSeleccionado} id={idSeleccionado} permisos={permisos} enPanel onEditar={editar} onVerUsuario={seleccionar} />
              </div>
            )}
          </ResponsiveDialog>
        </div>
      ) : (
        // Móvil/tablet: lista a ancho completo. Escritorio: split view lista | ficha
        <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
          <div className="space-y-4">
            {items.length === 0 ? vacio : (
              <ScrollArea className="lg:h-[calc(100dvh-22rem)] lg:min-h-[20rem]">
                <div className="lg:pr-3">{lista}</div>
              </ScrollArea>
            )}
            {paginacion}
          </div>
          <div className="hidden lg:block lg:sticky lg:top-28">{panelDetalle}</div>
        </div>
      )}

      <UsuarioFormDialog
        open={dialogo !== null}
        onOpenChange={(v) => { if (!v) setDialogo(null); }}
        modo={dialogo?.modo ?? "alta"}
        usuario={dialogo?.usuario}
        onExito={(id) => { if (id != null) seleccionar(id); }}
      />
    </div>
  );
}
