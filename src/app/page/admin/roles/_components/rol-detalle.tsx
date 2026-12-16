"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Loader2,
  Monitor,
  Pencil,
  Plus,
  Route,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserMinus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import {
  ConfirmDestructive,
  EmptyState,
  ErrorState,
  GroupedList,
  GroupedListItem,
  ResponsiveDialog,
  SearchField,
  StatusBadge,
  StickyToolbar,
  normalizar,
} from "@/components/system";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import {
  ErrorRoles,
  resumenCambios,
  useCatalogoPermisos,
  useEliminarRol,
  useGuardarRol,
  useRol,
  useRoles,
  useTabRol,
  useUsuariosAsignables,
  type Permiso,
  type RolDetalle as RolDetalleTipo,
  type TabRol,
  type UsuarioRol,
} from "../_lib/roles.api";
import type { PermisosRoles } from "../_lib/permisos";
import { rutas } from "../_lib/navegacion";
import { nombrePropio } from "../../usuarios/_lib/formato";
import { AvatarUsuario } from "../../usuarios/_components/avatar-usuario";
import { estadosRol } from "./fila-rol";
import { RolDatosDialog } from "./rol-datos-form";
import { CronologiaEntidad } from "../../auditoria/_components/cronologia-entidad";

export interface RolDetalleProps {
  id: number;
  permisos: PermisosRoles;
  /** `true` cuando vive en el panel derecho del split view (sin botón atrás). */
  enPanel?: boolean;
  /** Tras borrar el rol: en panel limpia la selección, en ruta vuelve a la lista. */
  onEliminado?: () => void;
}

function CabeceraSkeleton() {
  return (
    <div className="flex items-center gap-4">
      <Skeleton className="h-14 w-14 rounded-xl" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-3.5 w-1/3" />
      </div>
    </div>
  );
}

// ───────────────────────── Fila de permiso ─────────────────────────

interface FilaPermisoProps {
  permiso: Permiso;
  activo: boolean;
  /** Difiere del estado guardado. */
  cambiado: boolean;
  editable: boolean;
  onCambiar: (activo: boolean) => void;
}

function FilaPermiso({ permiso: p, activo, cambiado, editable, onCambiar }: FilaPermisoProps) {
  const idSwitch = `perm-${p.id}`;
  // En la base txt_nombre_permiso es igual al slug en los 67 permisos: el título
  // legible es la descripción, y el slug ya se muestra debajo en monoespaciada.
  const titulo = p.name === p.slug && p.description ? p.description : p.name;
  return (
    <li className={cn("flex min-h-11 items-center gap-3 px-4 py-2 transition-colors", cambiado && "bg-primary/5")}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <label htmlFor={idSwitch} className="text-sm font-medium">{titulo}</label>
          {p.sensitive && <StatusBadge tone="bad">sensible</StatusBadge>}
          {p.enforced === true ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0} className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <StatusBadge tone="info">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" /> servidor
                  </StatusBadge>
                </span>
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-xs">
                Lo exige el servidor en: {p.enforcedBy.length ? p.enforcedBy.join(", ") : "rutas protegidas"}
              </TooltipContent>
            </Tooltip>
          ) : p.enforced === false ? (
            <StatusBadge tone="neutral">solo pantalla</StatusBadge>
          ) : null}
        </div>
        <div className="truncate font-mono text-xs text-muted-foreground">{p.slug}</div>
        {p.description && p.description !== titulo && (
          <div className="text-xs text-muted-foreground">{p.description}</div>
        )}
      </div>
      {/* Zona táctil de 44px alrededor del interruptor */}
      <div className="flex h-11 w-11 shrink-0 items-center justify-center">
        <Switch
          id={idSwitch}
          checked={activo}
          disabled={!editable}
          onCheckedChange={onCambiar}
          aria-label={`Conceder ${titulo}`}
          className="h-6 w-11 [&>span]:h-5 [&>span]:w-5 data-[state=checked]:[&>span]:translate-x-5"
        />
      </div>
    </li>
  );
}

// ───────────────────────── Detalle ─────────────────────────

export function RolDetalle({ id, permisos, enPanel = false, onEliminado }: RolDetalleProps) {
  const { data: rol, isLoading, isError, error, refetch, isPlaceholderData } = useRol(id);
  const { data: catalogo, isLoading: cargandoCatalogo } = useCatalogoPermisos();
  const [tab, setTab] = useTabRol();
  const guardar = useGuardarRol();
  const eliminar = useEliminarRol();
  const { toast } = useToast();

  // Cambios pendientes: se guardan todos en una sola llamada
  const [permisosSel, setPermisosSel] = useState<Set<number> | null>(null); // null = sin cambios
  const [agregados, setAgregados] = useState<UsuarioRol[]>([]);
  const [quitados, setQuitados] = useState<Set<number>>(() => new Set());
  const [qPermisos, setQPermisos] = useState("");

  const [editarDatos, setEditarDatos] = useState(false);
  const [anadirAbierto, setAnadirAbierto] = useState(false);
  const [confirmEliminar, setConfirmEliminar] = useState(false);
  const [moverA, setMoverA] = useState<{ usuarios: UsuarioRol[]; destino: string } | null>(null);

  const { data: asignables, isLoading: cargandoAsignables, isError: errorAsignables } = useUsuariosAsignables(anadirAbierto && permisos.asignar);
  const { data: todosRoles } = useRoles();

  const original = useMemo(() => new Set(rol?.permissions ?? []), [rol?.permissions]);
  const seleccion = permisosSel ?? original;
  const permisosMas = [...seleccion].filter((p) => !original.has(p)).length;
  const permisosMenos = [...original].filter((p) => !seleccion.has(p)).length;
  const hayCambios = permisosMas + permisosMenos + agregados.length + quitados.size > 0;
  const resumen = resumenCambios({ permisosMas, permisosMenos, usuariosMas: agregados.length, usuariosMenos: quitados.size });

  // Catálogo filtrado por el buscador y agrupado por categoría
  const grupos = useMemo(() => {
    if (!catalogo) return [];
    const q = normalizar(qPermisos);
    const coincide = (p: Permiso) => !q || [p.name, p.slug, p.description].map(normalizar).join(" ").includes(q);
    const porCategoria = new Map<number, Permiso[]>();
    for (const p of catalogo.permissions) if (coincide(p)) porCategoria.set(p.categoryId, [...(porCategoria.get(p.categoryId) ?? []), p]);
    const conocidas = new Set(catalogo.categories.map((c) => c.id));
    const lista = catalogo.categories.map((c) => ({ ...c, permisos: porCategoria.get(c.id) ?? [] })).filter((c) => c.permisos.length);
    const sueltos = [...porCategoria.entries()].filter(([cid]) => !conocidas.has(cid)).flatMap(([, p]) => p);
    if (sueltos.length) lista.push({ id: -1, name: "Otros", permisos: sueltos });
    return lista;
  }, [catalogo, qPermisos]);

  // Usuarios visibles = guardados − quitados + agregados
  const usuariosVisibles = useMemo(() => {
    const base = (rol?.users ?? []).filter((u) => !quitados.has(u.id)).map((u) => ({ ...u, nuevo: false }));
    return [...base, ...agregados.map((u) => ({ ...u, nuevo: true }))];
  }, [rol?.users, quitados, agregados]);
  const idsVisibles = useMemo(() => new Set(usuariosVisibles.map((u) => u.id)), [usuariosVisibles]);

  if (isLoading && !rol) {
    return (
      <div className="space-y-6" aria-busy="true">
        <CabeceraSkeleton />
        <Skeleton className="h-11 rounded-lg" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }
  if (isError || !rol) {
    return <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => void refetch()} />;
  }

  const r: RolDetalleTipo = rol;
  const estados = estadosRol(r);
  const Icono = r.sensitive ? ShieldAlert : Shield;
  const subtitulo = [
    r.platform?.name ?? "Sin plataforma",
    r.area?.name,
    r.createdBy ? `creado por ${nombrePropio(r.createdBy)}` : null,
  ].filter(Boolean).join(" · ");

  const alternarPermiso = (pid: number, on: boolean) =>
    setPermisosSel((prev) => {
      const s = new Set(prev ?? original);
      if (on) s.add(pid); else s.delete(pid);
      return s;
    });

  const quitarUsuario = (u: UsuarioRol) => {
    if (agregados.some((x) => x.id === u.id)) setAgregados((prev) => prev.filter((x) => x.id !== u.id));
    else setQuitados((prev) => new Set(prev).add(u.id));
  };

  const anadirUsuario = (u: UsuarioRol) => {
    if (quitados.has(u.id)) {
      setQuitados((prev) => { const s = new Set(prev); s.delete(u.id); return s; });
      return;
    }
    if (!r.users.some((x) => x.id === u.id) && !agregados.some((x) => x.id === u.id)) setAgregados((prev) => [...prev, u]);
  };

  const descartar = () => {
    setPermisosSel(null);
    setAgregados([]);
    setQuitados(new Set());
  };

  const guardarTodo = async () => {
    try {
      await guardar.mutateAsync({
        id: r.id,
        actual: r,
        permissionIds: permisosSel ? [...permisosSel] : undefined,
        addUserIds: agregados.map((u) => u.id),
        removeUserIds: [...quitados],
      });
      toast.success(`Guardado: ${resumen}.`);
      descartar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    }
  };

  const terminarEliminacion = () => {
    toast.success(`Rol "${r.name}" eliminado.`);
    setConfirmEliminar(false);
    setMoverA(null);
    onEliminado?.();
  };

  const eliminarRol = async () => {
    try {
      await eliminar.mutateAsync({ id: r.id, usuarios: r.users });
      terminarEliminacion();
    } catch (e) {
      if (e instanceof ErrorRoles && e.code === "ROLE_HAS_USERS") {
        // Segundo paso: a qué rol mover a sus usuarios
        setConfirmEliminar(false);
        setMoverA({ usuarios: e.users?.length ? e.users : r.users, destino: "" });
        return;
      }
      toast.error(e instanceof Error ? e.message : "No se pudo eliminar el rol");
    }
  };

  const eliminarMoviendo = async () => {
    if (!moverA?.destino) return;
    try {
      await eliminar.mutateAsync({ id: r.id, moveTo: Number(moverA.destino), usuarios: moverA.usuarios });
      terminarEliminacion();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo eliminar el rol");
    }
  };

  const puedeTocar = permisos.editar || permisos.asignar;
  const nUsuarios = moverA?.usuarios.length ?? 0;

  return (
    <div className={cn("space-y-6", hayCambios && "pb-28 md:pb-0", isPlaceholderData && "opacity-90")}>
      {!enPanel && (
        <Button asChild variant="ghost" size="touch" className="-ml-3 lg:hidden">
          <Link href={rutas.lista}>
            <ArrowLeft aria-hidden="true" /> Roles
          </Link>
        </Button>
      )}

      {/* Cabecera */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span
            aria-hidden="true"
            className={cn(
              "inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-xl",
              r.sensitive ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300" : "bg-muted text-muted-foreground",
            )}
          >
            <Icono className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-xl font-semibold tracking-tight">{r.name}</h2>
            <p className="truncate text-sm text-muted-foreground">{subtitulo}</p>
            {r.description && <p className="mt-1 text-sm">{r.description}</p>}
            {estados.length > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {estados.map((e) => <StatusBadge key={e.label} tone={e.tone}>{e.label}</StatusBadge>)}
              </div>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {permisos.editar && (
            <Button type="button" variant="outline" size="touch" onClick={() => setEditarDatos(true)}>
              <Pencil aria-hidden="true" /> Editar datos
            </Button>
          )}
          {permisos.eliminar && (
            <Button
              type="button"
              variant="outline"
              size="touch"
              className="text-destructive hover:text-destructive"
              onClick={() => setConfirmEliminar(true)}
            >
              <Trash2 aria-hidden="true" /> Eliminar
            </Button>
          )}
        </div>
      </header>

      {/* Segmentos */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabRol)}>
        <TabsList className="grid h-11 w-full grid-cols-4 md:h-10">
          <TabsTrigger value="permisos" className="h-9 gap-1.5 md:h-8">
            Permisos <span className="text-xs text-muted-foreground tabular-nums">{seleccion.size}</span>
          </TabsTrigger>
          <TabsTrigger value="usuarios" className="h-9 gap-1.5 md:h-8">
            Usuarios <span className="text-xs text-muted-foreground tabular-nums">{usuariosVisibles.length}</span>
          </TabsTrigger>
          <TabsTrigger value="uso" className="h-9 md:h-8">Dónde se usa</TabsTrigger>
          <TabsTrigger value="historial" className="h-9 md:h-8">Historial</TabsTrigger>
        </TabsList>

        {/* ── Permisos ── */}
        <TabsContent value="permisos" className="mt-4 space-y-4">
          {cargandoCatalogo || !catalogo ? (
            <Skeleton className="h-64 rounded-xl" />
          ) : (
            <TooltipProvider delayDuration={200}>
              <SearchField value={qPermisos} onChange={setQPermisos} placeholder="Buscar permiso por nombre o slug" delay={150} />
              {!permisos.editar && (
                <p className="text-xs text-muted-foreground">Solo lectura: hace falta ROLE:UPDATE para cambiar permisos.</p>
              )}
              {grupos.length === 0 ? (
                <EmptyState icon={Shield} title="Ningún permiso coincide" description="Prueba con otro nombre o slug." />
              ) : (
                grupos.map((cat) => {
                  const activos = cat.permisos.filter((p) => seleccion.has(p.id)).length;
                  return (
                    <GroupedList key={cat.id} title={`${cat.name} · ${activos}/${cat.permisos.length}`}>
                      {cat.permisos.map((p) => (
                        <FilaPermiso
                          key={p.id}
                          permiso={p}
                          activo={seleccion.has(p.id)}
                          cambiado={seleccion.has(p.id) !== original.has(p.id)}
                          editable={permisos.editar}
                          onCambiar={(on) => alternarPermiso(p.id, on)}
                        />
                      ))}
                    </GroupedList>
                  );
                })
              )}
            </TooltipProvider>
          )}
        </TabsContent>

        {/* ── Usuarios ── */}
        <TabsContent value="usuarios" className="mt-4 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground tabular-nums">
              {usuariosVisibles.length === 0
                ? "Nadie tiene este rol"
                : `${usuariosVisibles.length} ${usuariosVisibles.length === 1 ? "usuario" : "usuarios"}`}
            </p>
            {permisos.asignar && (
              <Button type="button" variant="outline" size="touch" onClick={() => setAnadirAbierto(true)}>
                <Plus aria-hidden="true" /> Añadir
              </Button>
            )}
          </div>
          {usuariosVisibles.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Sin usuarios"
              description={permisos.asignar ? "Añade a quien deba tener este rol." : "Nadie tiene asignado este rol."}
            />
          ) : (
            <GroupedList>
              {usuariosVisibles.map((u) => (
                <li
                  key={u.id}
                  className={cn("flex min-h-14 items-center gap-3 px-4 py-2", u.nuevo && "bg-primary/5")}
                >
                  <AvatarUsuario nombre={u.name} area={u.area} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className={cn("truncate text-sm font-medium", !u.active && "text-muted-foreground")}>{nombrePropio(u.name)}</div>
                    <div className="truncate text-xs text-muted-foreground">{[u.username, u.area].filter(Boolean).join(" · ")}</div>
                  </div>
                  {!u.active && <StatusBadge tone="neutral">Inactivo</StatusBadge>}
                  {u.nuevo && <StatusBadge tone="ok">Nuevo</StatusBadge>}
                  {permisos.asignar && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-touch"
                      aria-label={`Quitar el rol a ${nombrePropio(u.name)}`}
                      onClick={() => quitarUsuario(u)}
                    >
                      <UserMinus aria-hidden="true" />
                    </Button>
                  )}
                </li>
              ))}
            </GroupedList>
          )}
        </TabsContent>

        {/* ── Dónde se usa ── */}
        <TabsContent value="uso" className="mt-4 space-y-4">
          {r.legado ? (
            <EmptyState
              icon={Route}
              title="Disponible con el backend nuevo"
              description="El mapa de rutas y pantallas por permiso llega con la fase 3 del servidor."
            />
          ) : r.usage.routes.length === 0 && r.usage.screens.length === 0 ? (
            <EmptyState
              icon={Route}
              title="Ningún permiso de este rol protege rutas o pantallas conocidas"
              description="Sus permisos solo muestran u ocultan elementos de la interfaz."
            />
          ) : (
            <>
              {r.usage.screens.length > 0 && (
                <GroupedList title={`Pantallas · ${r.usage.screens.length}`}>
                  {r.usage.screens.map((s) => <GroupedListItem key={s} icon={Monitor} label={s} />)}
                </GroupedList>
              )}
              {r.usage.routes.length > 0 && (
                <GroupedList title={`Rutas del servidor · ${r.usage.routes.length}`}>
                  {r.usage.routes.map((ruta) => (
                    <GroupedListItem key={ruta} icon={Route} label={<span className="font-mono text-xs">{ruta}</span>} className="min-h-11" />
                  ))}
                </GroupedList>
              )}
            </>
          )}
        </TabsContent>

        {/* ── Historial (auditoría, fase 4) ── */}
        <TabsContent value="historial" className="mt-4 space-y-4">
          <CronologiaEntidad type="rol" id={r.id} limite={10} />
        </TabsContent>
      </Tabs>

      {/* Barra de guardado: solo con cambios pendientes */}
      {puedeTocar && hayCambios && (
        <div className="md:flex md:items-center md:justify-between md:gap-4 md:rounded-xl md:border md:bg-card md:px-4 md:py-3">
          <p aria-live="polite" className="hidden text-sm text-muted-foreground md:block">
            Cambios sin guardar: {resumen}.
          </p>
          <StickyToolbar>
            <span className="sr-only md:hidden" aria-live="polite">Cambios sin guardar: {resumen}</span>
            <Button type="button" variant="outline" size="touch" disabled={guardar.isPending} onClick={descartar}>
              Cancelar
            </Button>
            <Button type="button" size="touch" disabled={guardar.isPending} aria-busy={guardar.isPending} onClick={() => void guardarTodo()}>
              {guardar.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
              Guardar
            </Button>
          </StickyToolbar>
        </div>
      )}

      {/* Diálogos */}
      <RolDatosDialog open={editarDatos} onOpenChange={setEditarDatos} modo="edicion" rol={r} />

      <ResponsiveDialog
        open={anadirAbierto}
        onOpenChange={setAnadirAbierto}
        size="md"
        title="Añadir usuarios"
        description="Se añaden a la lista de cambios; se guardan con el botón Guardar."
        footer={
          <Button type="button" size="touch" className="w-full sm:w-auto" onClick={() => setAnadirAbierto(false)}>
            Listo
          </Button>
        }
      >
        <Command
          className="rounded-lg border"
          filter={(valor, busqueda) => (normalizar(valor).includes(normalizar(busqueda)) ? 1 : 0)}
        >
          <CommandInput placeholder="Nombre, usuario o área…" className="h-11 md:h-10" autoFocus />
          <CommandList className="max-h-[55dvh] md:max-h-80">
            {cargandoAsignables ? (
              <div className="p-4 text-sm text-muted-foreground">Cargando usuarios…</div>
            ) : errorAsignables ? (
              // `get-all-users` exige ADMIN:USERS: con solo ROLE:ASSIGN no hay lista que ofrecer
              <div role="alert" className="p-4 text-sm text-destructive">
                No se pudo cargar la lista de usuarios. Hace falta el permiso ADMIN:USERS para verla.
              </div>
            ) : (
              <>
                <CommandEmpty>Nadie coincide.</CommandEmpty>
                <CommandGroup>
                  {(asignables ?? []).map((u) => {
                    const yaEsta = idsVisibles.has(u.id);
                    return (
                      <CommandItem
                        key={u.id}
                        value={`${u.name} ${u.username} ${u.area ?? ""}`}
                        onSelect={() => (yaEsta ? quitarUsuario(u) : anadirUsuario(u))}
                        className="min-h-11 gap-3"
                      >
                        <AvatarUsuario nombre={u.name} area={u.area} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{nombrePropio(u.name)}</span>
                          <span className="block truncate text-xs text-muted-foreground">{[u.username, u.area].filter(Boolean).join(" · ")}</span>
                        </span>
                        <Check className={cn("h-4 w-4 shrink-0", yaEsta ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                        <span className="sr-only">{yaEsta ? "Asignado" : "Sin asignar"}</span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </ResponsiveDialog>

      <ConfirmDestructive
        open={confirmEliminar}
        onOpenChange={setConfirmEliminar}
        title={`¿Eliminar el rol "${r.name}"?`}
        description={
          r.users.length
            ? `Lo tienen ${r.users.length} ${r.users.length === 1 ? "usuario" : "usuarios"}: te pediremos a qué rol moverlos. Sus sesiones se cierran en menos de 15 minutos.`
            : "Nadie lo tiene asignado. Esta acción no se puede deshacer."
        }
        confirmLabel="Eliminar"
        onConfirm={eliminarRol}
        loading={eliminar.isPending}
      />

      {/* Paso 2: mover usuarios antes de borrar */}
      <ResponsiveDialog
        open={moverA !== null}
        onOpenChange={(v) => { if (!v && !eliminar.isPending) setMoverA(null); }}
        size="sm"
        title={`Mover sus ${nUsuarios} ${nUsuarios === 1 ? "usuario" : "usuarios"} a…`}
        description={`"${r.name}" no se puede borrar mientras tenga usuarios. Elige el rol que los recibirá.`}
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" size="touch" disabled={eliminar.isPending} onClick={() => setMoverA(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="touch"
              disabled={!moverA?.destino || eliminar.isPending}
              aria-busy={eliminar.isPending}
              onClick={() => void eliminarMoviendo()}
            >
              {eliminar.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
              Mover y eliminar
            </Button>
          </div>
        }
      >
        <div className="space-y-3 pb-2">
          <Select value={moverA?.destino ?? ""} onValueChange={(v) => setMoverA((prev) => (prev ? { ...prev, destino: v } : prev))}>
            <SelectTrigger className="h-11 md:h-10" aria-label="Rol destino">
              <SelectValue placeholder="Elegir rol destino" />
            </SelectTrigger>
            <SelectContent>
              {(todosRoles ?? []).filter((x) => x.id !== r.id).map((x) => (
                <SelectItem key={x.id} value={String(x.id)} className="min-h-10">
                  {x.name}
                  {x.platform && <span className="text-muted-foreground"> · {x.platform.name}</span>}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {moverA && moverA.usuarios.length > 0 && (
            <ul className="max-h-40 space-y-1 overflow-y-auto text-sm text-muted-foreground">
              {moverA.usuarios.map((u) => <li key={u.id} className="truncate">{nombrePropio(u.name)}</li>)}
            </ul>
          )}
        </div>
      </ResponsiveDialog>
    </div>
  );
}
