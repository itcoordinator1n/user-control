"use client";

/**
 * Capa de datos de Roles (fase 3): tipos del contrato
 * (docs/sistema-rediseno-contrato.md §1 y §3), hooks react-query y
 * sincronización de filtros con la URL.
 *
 * Mientras el backend de fase 3 no esté desplegado, `GET /roles` responde 404:
 * entonces se cae a `get-roles`, `get-permissions`, `get-platforms`,
 * `get-role-permissions/:id`, `get-role-users/:id` y las escrituras legadas.
 */
import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, fetchConSesion, leerError } from "@/lib/api";
import { normalizar } from "@/components/system";

// ───────────────────────── Tipos del contrato ─────────────────────────

export interface RefNombre {
  id: number;
  name: string;
}

export interface Plataforma {
  id: number;
  slug: string;
  name: string;
  color?: string | null;
}

export interface Rol {
  id: number;
  name: string;
  description: string;
  area: RefNombre | null;
  platform: Plataforma | null;
  usersCount: number;
  activeUsersCount: number;
  permissionsCount: number;
  /** Concede algún permiso de administración. */
  sensitive: boolean;
  active: boolean;
  createdBy: string | null;
  createdAt: string | null;
  /** true cuando los datos salieron de los endpoints legados. */
  legado?: boolean;
}

export interface UsuarioRol {
  id: number;
  name: string;
  username: string;
  area: string | null;
  active: boolean;
}

export interface UsoRol {
  routes: string[];
  screens: string[];
}

export interface RolDetalle extends Rol {
  permissions: number[];
  users: UsuarioRol[];
  usage: UsoRol;
}

export interface Permiso {
  id: number;
  slug: string;
  name: string;
  description: string;
  categoryId: number;
  /** `null` cuando el legado no lo sabe (sin catálogo nuevo). */
  enforced: boolean | null;
  enforcedBy: string[];
  sensitive: boolean;
  screens: string[];
  /** Cuántos roles lo tienen. */
  roles: number;
}

export interface Catalogo {
  platforms: Plataforma[];
  categories: RefNombre[];
  permissions: Permiso[];
  /** Áreas para el formulario (no está en §1; sale de `get-areas`). */
  areas: RefNombre[];
  legado?: boolean;
}

export interface Matriz {
  roles: RefNombre[];
  permissions: { id: number; slug: string; categoryId: number }[];
  cells: Record<string, number[]>;
}

/** Datos básicos editables de un rol. */
export interface RolInput {
  name: string;
  description: string;
  areaId: number;
  platformId: number | null;
}

export interface GuardarRolInput {
  id: number;
  /** Detalle vigente: el legado necesita el cuerpo completo para `update-role`. */
  actual: RolDetalle;
  datos?: Partial<RolInput>;
  permissionIds?: number[];
  addUserIds?: number[];
  removeUserIds?: number[];
}

export type TabRol = "permisos" | "usuarios" | "uso" | "historial";
export type FlagRol = "sensibles" | "sin_usuarios";

export interface RolesParams {
  q: string;
  /** id de plataforma; `0` = sin plataforma. */
  plat: number | null;
  flags: FlagRol[];
}

export const PARAMS_POR_DEFECTO: RolesParams = { q: "", plat: null, flags: [] };

/** Error con `details.{campo}` (400) o `users` (409 ROLE_HAS_USERS). */
export class ErrorRoles extends ApiError {
  details?: Record<string, string>;
  users?: UsuarioRol[];
  constructor(message: string, status: number, code?: string, details?: Record<string, string>, users?: UsuarioRol[]) {
    super(message, status, code);
    this.name = "ErrorRoles";
    this.details = details;
    this.users = users;
  }
}

const BASE = "/api/rolAdministration";

// Slugs que conceden administración (contrato §1). El catálogo nuevo ya lo
// manda calculado; esto solo se usa con el legado.
const SENSIBLES = /^(ADMIN:USERS|ROLE:[A-Z_]+|USER:MANAGE_CREDENTIALS|USER:DELETE|dashboard:all:view|RRHH:ADMIN|TICKET:ADMIN|PROD:ADMIN|EQUIPO:ADMIN)$/;
export const esSensible = (slug: string) => SENSIBLES.test(slug);

// ───────────────────────── Utilidades ─────────────────────────

async function lanzarError(res: Response): Promise<never> {
  let code: string | undefined;
  let details: Record<string, string> | undefined;
  let users: UsuarioRol[] | undefined;
  try {
    const body = await res.clone().json();
    code = body?.code;
    if (body?.details && typeof body.details === "object") details = body.details;
    if (Array.isArray(body?.users)) users = body.users.map(desdeUsuarioContrato);
  } catch {
    /* sin JSON */
  }
  throw new ErrorRoles(await leerError(res), res.status, code, details, users);
}

/** 404 sin `code: NOT_FOUND` = la ruta nueva no existe todavía. */
async function rutaNoExiste(res: Response): Promise<boolean> {
  if (res.status !== 404) return false;
  const body = await res.clone().json().catch(() => null);
  return body?.code !== "NOT_FOUND";
}

async function leerJson<T>(res: Response): Promise<T> {
  if (!res.ok) await lanzarError(res);
  return (await res.json()) as T;
}

const cmpTexto = (a: string, b: string) => a.localeCompare(b, "es", { sensitivity: "base" });

function desdeUsuarioContrato(u: any): UsuarioRol {
  return {
    id: Number(u.id),
    name: u.name ?? u.nombre ?? "",
    username: u.username ?? u.nombreUsuario ?? "",
    area: u.area?.name ?? u.area ?? u.nombreArea ?? null,
    active: u.active ?? (u.estado === undefined ? true : u.estado === 1 || u.estado === true),
  };
}

function desdeRolContrato(r: any): Rol {
  return {
    id: Number(r.id),
    name: r.name ?? "",
    description: r.description ?? "",
    area: r.area ? { id: Number(r.area.id), name: r.area.name ?? "" } : null,
    platform: r.platform ? { id: Number(r.platform.id), slug: r.platform.slug ?? "", name: r.platform.name ?? "", color: r.platform.color ?? null } : null,
    usersCount: Number(r.usersCount ?? 0),
    activeUsersCount: Number(r.activeUsersCount ?? r.usersCount ?? 0),
    permissionsCount: Number(r.permissionsCount ?? 0),
    sensitive: Boolean(r.sensitive),
    active: r.active ?? true,
    createdBy: r.createdBy ?? null,
    createdAt: r.createdAt ?? null,
  };
}

function desdeDetalleContrato(r: any): RolDetalle {
  return {
    ...desdeRolContrato(r),
    permissions: Array.isArray(r.permissions) ? r.permissions.map(Number) : [],
    users: Array.isArray(r.users) ? r.users.map(desdeUsuarioContrato) : [],
    usage: { routes: r.usage?.routes ?? [], screens: r.usage?.screens ?? [] },
  };
}

/** Fila de `get-roles` (legado) → `Rol` sin contadores de permisos (se completan con la matriz). */
function desdeRolLegado(r: any): Rol {
  const usuarios: string[] = Array.isArray(r.usuarios) ? r.usuarios : [];
  return {
    id: Number(r.id_rol),
    name: r.nombre_rol ?? "",
    description: r.descripcion ?? "",
    area: r.area?.int_id_area ? { id: Number(r.area.int_id_area), name: r.area.nombre_area ?? "" } : null,
    platform: r.plataforma ? { id: Number(r.plataforma.id), slug: r.plataforma.slug ?? "", name: r.plataforma.nombre ?? "", color: r.plataforma.color ?? null } : null,
    usersCount: usuarios.length,
    // El legado no distingue activos: se asume que todos lo son
    activeUsersCount: usuarios.length,
    permissionsCount: 0,
    sensitive: false,
    active: true,
    createdBy: null,
    createdAt: r.dte_fecha_creacion ?? null,
    legado: true,
  };
}

/** Texto en el que busca el filtro de la lista: nombre, descripción, plataforma, área. */
export function textoRol(r: Rol): string {
  return [r.name, r.description, r.platform?.name, r.platform?.slug, r.area?.name].map(normalizar).join(" ");
}

/** Filtra en cliente (la lista completa cabe en una llamada). */
export function filtrarRoles(roles: Rol[], p: RolesParams): Rol[] {
  const q = normalizar(p.q);
  let lista = q ? roles.filter((r) => textoRol(r).includes(q)) : roles;
  if (p.plat != null) lista = lista.filter((r) => (p.plat === 0 ? !r.platform : r.platform?.id === p.plat));
  if (p.flags.includes("sensibles")) lista = lista.filter((r) => r.sensitive);
  if (p.flags.includes("sin_usuarios")) lista = lista.filter((r) => r.activeUsersCount === 0);
  return [...lista].sort((a, b) => cmpTexto(a.name, b.name));
}

/** Cuerpo legado de `update-role`/`create-role` a partir de los datos nuevos. */
function aCuerpoLegado(datos: RolInput, permissions: number[]) {
  return {
    name: datos.name,
    description: datos.description,
    area: datos.areaId,
    permissions,
    platform_id: datos.platformId,
  };
}

// ───────────────────────── Fetchers legados ─────────────────────────
// compatibilidad hasta desplegar fase 3 backend

interface Legado {
  roles: () => Promise<Rol[]>;
  catalogo: () => Promise<Catalogo>;
  permisosDeRol: (id: number) => Promise<number[]>;
  usuariosDeRol: (id: number) => Promise<UsuarioRol[]>;
  matriz: () => Promise<Matriz>;
}

async function fetchRolesLegado(token: string): Promise<Rol[]> {
  const res = await fetchConSesion(`${BASE}/get-roles?page=1&limit=100`, {}, token);
  const data = await leerJson<any>(res);
  const filas = Array.isArray(data) ? data : data?.roles ?? [];
  return filas.map(desdeRolLegado);
}

async function fetchAreas(token: string): Promise<RefNombre[]> {
  // Solo exige autenticación; si falla, el formulario se queda sin áreas pero la pantalla sigue
  try {
    const res = await fetchConSesion(`/api/areaAdministration/get-areas`, {}, token);
    if (!res.ok) return [];
    const d = await res.json();
    return (Array.isArray(d) ? d : []).map((a: any) => ({ id: Number(a.id ?? a.int_id_area), name: a.nombre ?? a.name ?? a.txt_nombre_area ?? "" }));
  } catch {
    return [];
  }
}

async function fetchCatalogoLegado(token: string): Promise<Catalogo> {
  const [permRes, platRes, areas] = await Promise.all([
    fetchConSesion(`${BASE}/get-permissions`, {}, token),
    fetchConSesion(`${BASE}/get-platforms`, {}, token),
    fetchAreas(token),
  ]);
  const categorias = await leerJson<any[]>(permRes);
  const plataformas = await leerJson<any[]>(platRes);

  const categories: RefNombre[] = [];
  const permissions: Permiso[] = [];
  for (const c of Array.isArray(categorias) ? categorias : []) {
    categories.push({ id: Number(c.id_categoria), name: c.nombre_categoria ?? "" });
    // El legado agrupa por acción ({ create: [...], view: [...] }); aquí se aplana
    for (const lista of Object.values(c.permisos ?? {})) {
      for (const p of lista as any[]) {
        const slug = p.txt_slug ?? p.txt_nombre_permiso ?? "";
        permissions.push({
          id: Number(p.id_permiso),
          slug,
          name: p.txt_nombre_permiso ?? slug,
          description: p.txt_descripcion ?? "",
          categoryId: Number(c.id_categoria),
          enforced: null,
          enforcedBy: [],
          sensitive: esSensible(slug),
          screens: [],
          roles: 0,
        });
      }
    }
  }
  return {
    platforms: (Array.isArray(plataformas) ? plataformas : []).map((p: any) => ({
      id: Number(p.id_plataforma ?? p.id),
      slug: p.txt_slug ?? p.slug ?? "",
      name: p.txt_nombre ?? p.name ?? "",
      color: p.txt_color ?? p.color ?? null,
    })),
    categories: categories.sort((a, b) => a.id - b.id),
    permissions: permissions.sort((a, b) => a.categoryId - b.categoryId || cmpTexto(a.slug, b.slug)),
    areas: areas.sort((a, b) => cmpTexto(a.name, b.name)),
    legado: true,
  };
}

async function fetchPermisosDeRolLegado(token: string, id: number): Promise<number[]> {
  const res = await fetchConSesion(`${BASE}/get-role-permissions/${id}`, {}, token);
  const d = await leerJson<any>(res);
  return Array.isArray(d) ? d.map(Number) : [];
}

async function fetchUsuariosDeRolLegado(token: string, id: number): Promise<UsuarioRol[]> {
  const res = await fetchConSesion(`${BASE}/get-role-users/${id}`, {}, token);
  const d = await leerJson<any>(res);
  return (Array.isArray(d) ? d : []).map(desdeUsuarioContrato).sort((a, b) => cmpTexto(a.name, b.name));
}

/** Matriz legada: una llamada por rol a `get-role-permissions`. */
async function fetchMatrizLegado(legado: Legado): Promise<Matriz> {
  const [roles, catalogo] = await Promise.all([legado.roles(), legado.catalogo()]);
  const celdas = await Promise.all(roles.map((r) => legado.permisosDeRol(r.id)));
  const cells: Record<string, number[]> = {};
  roles.forEach((r, i) => { cells[String(r.id)] = [...celdas[i]].sort((a, b) => a - b); });
  return {
    roles: roles.map((r) => ({ id: r.id, name: r.name })).sort((a, b) => cmpTexto(a.name, b.name)),
    permissions: catalogo.permissions.map((p) => ({ id: p.id, slug: p.slug, categoryId: p.categoryId })),
    cells,
  };
}

// ───────────────────────── Fetchers del contrato ─────────────────────────

async function fetchLista(token: string, legado: Legado): Promise<Rol[]> {
  const res = await fetchConSesion(`${BASE}/roles`, {}, token);
  if (await rutaNoExiste(res)) {
    // compatibilidad hasta desplegar fase 3 backend: contadores de permisos desde la matriz
    const [roles, matriz, catalogo] = await Promise.all([legado.roles(), legado.matriz(), legado.catalogo()]);
    const sensibles = new Set(catalogo.permissions.filter((p) => p.sensitive).map((p) => p.id));
    return roles.map((r) => {
      const ids = matriz.cells[String(r.id)] ?? [];
      return { ...r, permissionsCount: ids.length, sensitive: ids.some((id) => sensibles.has(id)) };
    });
  }
  const data = await leerJson<any>(res);
  const filas = Array.isArray(data) ? data : data?.items ?? [];
  return filas.map(desdeRolContrato);
}

async function fetchDetalle(token: string, id: number, legado: Legado): Promise<RolDetalle> {
  const res = await fetchConSesion(`${BASE}/roles/${id}`, {}, token);
  if (res.status === 404) {
    if (!(await rutaNoExiste(res))) throw new ErrorRoles("Rol no encontrado", 404, "NOT_FOUND");
    // compatibilidad hasta desplegar fase 3 backend
    const [roles, permissions, users, catalogo] = await Promise.all([
      legado.roles(), legado.permisosDeRol(id), legado.usuariosDeRol(id), legado.catalogo(),
    ]);
    const r = roles.find((x) => x.id === id);
    if (!r) throw new ErrorRoles("Rol no encontrado", 404, "NOT_FOUND");
    const sensibles = new Set(catalogo.permissions.filter((p) => p.sensitive).map((p) => p.id));
    return {
      ...r,
      usersCount: users.length,
      activeUsersCount: users.filter((u) => u.active).length,
      permissionsCount: permissions.length,
      sensitive: permissions.some((p) => sensibles.has(p)),
      permissions,
      users,
      usage: { routes: [], screens: [] },
    };
  }
  return desdeDetalleContrato(await leerJson<any>(res));
}

async function fetchCatalogo(token: string): Promise<Catalogo> {
  const res = await fetchConSesion(`${BASE}/catalog`, {}, token);
  if (await rutaNoExiste(res)) return fetchCatalogoLegado(token); // compatibilidad hasta desplegar fase 3 backend
  const [d, areas] = await Promise.all([leerJson<any>(res), fetchAreas(token)]);
  return {
    platforms: (d.platforms ?? []).map((p: any) => ({ id: Number(p.id), slug: p.slug ?? "", name: p.name ?? "", color: p.color ?? null })),
    categories: (d.categories ?? []).map((c: any) => ({ id: Number(c.id), name: c.name ?? "" })),
    permissions: (d.permissions ?? []).map((p: any) => ({
      id: Number(p.id),
      slug: p.slug ?? "",
      name: p.name ?? p.slug ?? "",
      description: p.description ?? "",
      categoryId: Number(p.categoryId),
      enforced: Boolean(p.enforced),
      enforcedBy: Array.isArray(p.enforcedBy) ? p.enforcedBy : [],
      sensitive: Boolean(p.sensitive),
      screens: Array.isArray(p.screens) ? p.screens : [],
      roles: Number(p.roles ?? 0),
    })),
    areas: areas.sort((a, b) => cmpTexto(a.name, b.name)),
  };
}

async function fetchMatriz(token: string, legado: Legado): Promise<Matriz> {
  const res = await fetchConSesion(`${BASE}/matrix`, {}, token);
  if (await rutaNoExiste(res)) return legado.matriz(); // compatibilidad hasta desplegar fase 3 backend
  const d = await leerJson<any>(res);
  return {
    roles: (d.roles ?? []).map((r: any) => ({ id: Number(r.id), name: r.name ?? "" })),
    permissions: (d.permissions ?? []).map((p: any) => ({ id: Number(p.id), slug: p.slug ?? "", categoryId: Number(p.categoryId) })),
    cells: d.cells ?? {},
  };
}

/** Usuarios activos a los que se puede asignar el rol (`get-all-users`, exige ADMIN:USERS). */
async function fetchAsignables(token: string): Promise<UsuarioRol[]> {
  const res = await fetchConSesion(`/api/userAdministration/get-all-users`, {}, token);
  if (res.status === 404) return []; // el legado devuelve 404 con la tabla vacía
  const d = await leerJson<any>(res);
  return (Array.isArray(d) ? d : [])
    .map((u: any) => ({
      id: Number(u.id),
      name: u.name ?? u.nombre ?? "",
      username: u.username ?? u.nombreUsuario ?? "",
      area: u.area?.name ?? u.nombreArea ?? null,
      active: u.active ?? (u.estado === 1 || u.estado === true),
    }))
    .filter((u: UsuarioRol) => u.active)
    .sort((a: UsuarioRol, b: UsuarioRol) => cmpTexto(a.name, b.name));
}

// ───────────────────────── Claves de caché ─────────────────────────

export const clavesRoles = {
  todo: ["roles"] as const,
  lista: ["roles", "lista"] as const,
  detalle: (id: number) => ["roles", "detalle", id] as const,
  catalogo: ["roles", "catalogo"] as const,
  matriz: ["roles", "matriz"] as const,
  asignables: ["roles", "asignables"] as const,
  legado: {
    roles: ["roles", "legado", "roles"] as const,
    permisos: (id: number) => ["roles", "legado", "permisos", id] as const,
    usuarios: (id: number) => ["roles", "legado", "usuarios", id] as const,
    matriz: ["roles", "legado", "matriz"] as const,
  },
};

function useToken(): string | undefined {
  const { data } = useSession();
  return data?.user?.accessToken;
}

/** Fetchers legados con caché compartida (cada uno se pide una vez por invalidación). */
function useLegado(token?: string): Legado {
  const qc = useQueryClient();
  return useMemo<Legado>(() => {
    const legado: Legado = {
      roles: () => qc.fetchQuery({ queryKey: clavesRoles.legado.roles, queryFn: () => fetchRolesLegado(token!), staleTime: 30_000 }),
      catalogo: () => qc.fetchQuery({ queryKey: clavesRoles.catalogo, queryFn: () => fetchCatalogo(token!), staleTime: 5 * 60_000 }),
      permisosDeRol: (id) => qc.fetchQuery({ queryKey: clavesRoles.legado.permisos(id), queryFn: () => fetchPermisosDeRolLegado(token!, id), staleTime: 30_000 }),
      usuariosDeRol: (id) => qc.fetchQuery({ queryKey: clavesRoles.legado.usuarios(id), queryFn: () => fetchUsuariosDeRolLegado(token!, id), staleTime: 30_000 }),
      matriz: () => qc.fetchQuery({ queryKey: clavesRoles.legado.matriz, queryFn: () => fetchMatrizLegado(legado), staleTime: 30_000 }),
    };
    return legado;
  }, [qc, token]);
}

// ───────────────────────── Hooks de lectura ─────────────────────────

export function useRoles() {
  const token = useToken();
  const legado = useLegado(token);
  return useQuery({
    queryKey: clavesRoles.lista,
    queryFn: () => fetchLista(token!, legado),
    enabled: Boolean(token),
    placeholderData: keepPreviousData,
  });
}

export function useRol(id: number | null) {
  const token = useToken();
  const qc = useQueryClient();
  const legado = useLegado(token);
  return useQuery({
    queryKey: clavesRoles.detalle(id ?? 0),
    queryFn: () => fetchDetalle(token!, id!, legado),
    enabled: Boolean(token) && id != null && id > 0,
    // Mientras llega el detalle, se muestra lo que ya hay en la lista
    placeholderData: () => {
      if (id == null) return undefined;
      const r = qc.getQueryData<Rol[]>(clavesRoles.lista)?.find((x) => x.id === id);
      return r ? { ...r, permissions: [], users: [], usage: { routes: [], screens: [] } } : undefined;
    },
  });
}

export function useCatalogoPermisos(habilitado = true) {
  const token = useToken();
  return useQuery({
    queryKey: clavesRoles.catalogo,
    queryFn: () => fetchCatalogo(token!),
    enabled: Boolean(token) && habilitado,
    staleTime: 5 * 60_000,
  });
}

export function useMatriz(habilitado = true) {
  const token = useToken();
  const legado = useLegado(token);
  return useQuery({
    queryKey: clavesRoles.matriz,
    queryFn: () => fetchMatriz(token!, legado),
    enabled: Boolean(token) && habilitado,
    staleTime: 60_000,
  });
}

export function useUsuariosAsignables(habilitado = true) {
  const token = useToken();
  return useQuery({
    queryKey: clavesRoles.asignables,
    queryFn: () => fetchAsignables(token!),
    enabled: Boolean(token) && habilitado,
    staleTime: 60_000,
  });
}

// ───────────────────────── Mutaciones ─────────────────────────

function useInvalidar() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: clavesRoles.todo });
    // Los roles de los usuarios cambian también en su ficha
    void qc.invalidateQueries({ queryKey: ["usuarios"] });
  };
}

/** Texto de resumen de un cambio pendiente: "añade 2 permisos, quita 1 usuario". */
export function resumenCambios(c: { permisosMas: number; permisosMenos: number; usuariosMas: number; usuariosMenos: number }): string {
  const partes: string[] = [];
  const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;
  if (c.permisosMas) partes.push(`añade ${plural(c.permisosMas, "permiso", "permisos")}`);
  if (c.permisosMenos) partes.push(`quita ${plural(c.permisosMenos, "permiso", "permisos")}`);
  if (c.usuariosMas) partes.push(`añade ${plural(c.usuariosMas, "usuario", "usuarios")}`);
  if (c.usuariosMenos) partes.push(`quita ${plural(c.usuariosMenos, "usuario", "usuarios")}`);
  return partes.join(", ");
}

/**
 * Guarda datos, permisos y usuarios en UNA llamada (`PUT /roles/:id`, transaccional).
 * Sin backend nuevo, hace las llamadas legadas en secuencia: `update-role`
 * (datos + permisos completos) y después `assign-user-role` / `remove-user-role`
 * por cada usuario. Devuelve el detalle si el backend lo manda; si no, `null`.
 */
export function useGuardarRol() {
  const token = useToken();
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async (input: GuardarRolInput): Promise<RolDetalle | null> => {
      const { id, actual, datos, permissionIds, addUserIds, removeUserIds } = input;
      const cuerpo: Record<string, unknown> = { ...datos };
      if (permissionIds) cuerpo.permissionIds = permissionIds;
      if (addUserIds?.length) cuerpo.addUserIds = addUserIds;
      if (removeUserIds?.length) cuerpo.removeUserIds = removeUserIds;

      const res = await fetchConSesion(`${BASE}/roles/${id}`, { method: "PUT", body: JSON.stringify(cuerpo) }, token);
      if (!(await rutaNoExiste(res))) return desdeDetalleContrato(await leerJson<any>(res));

      // compatibilidad hasta desplegar fase 3 backend: secuencia de llamadas legadas (no atómica)
      if (datos || permissionIds) {
        const completos: RolInput = {
          name: datos?.name ?? actual.name,
          description: datos?.description ?? actual.description,
          areaId: datos?.areaId ?? actual.area?.id ?? 0,
          platformId: datos?.platformId === undefined ? actual.platform?.id ?? null : datos.platformId,
        };
        const r = await fetchConSesion(
          `${BASE}/update-role/${id}`,
          { method: "PUT", body: JSON.stringify(aCuerpoLegado(completos, permissionIds ?? actual.permissions)) },
          token,
        );
        if (!r.ok) await lanzarError(r);
      }
      for (const idUsuario of addUserIds ?? []) {
        const r = await fetchConSesion(`${BASE}/assign-user-role`, { method: "POST", body: JSON.stringify({ id_usuario: idUsuario, id_rol: id }) }, token);
        if (!r.ok) await lanzarError(r);
      }
      for (const idUsuario of removeUserIds ?? []) {
        const r = await fetchConSesion(`${BASE}/remove-user-role`, { method: "POST", body: JSON.stringify({ id_usuario: idUsuario, id_rol: id }) }, token);
        if (!r.ok) await lanzarError(r);
      }
      return null;
    },
    onSettled: invalidar,
  });
}

export function useCrearRol() {
  const token = useToken();
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async (datos: RolInput): Promise<number> => {
      const res = await fetchConSesion(`${BASE}/roles`, { method: "POST", body: JSON.stringify({ ...datos, permissionIds: [] }) }, token);
      if (!(await rutaNoExiste(res))) {
        const d = await leerJson<any>(res);
        return Number(d?.id);
      }
      // compatibilidad hasta desplegar fase 3 backend
      const r = await fetchConSesion(`${BASE}/create-role`, { method: "POST", body: JSON.stringify(aCuerpoLegado(datos, [])) }, token);
      const d = await leerJson<any>(r);
      return Number(d?.rolId ?? d?.id);
    },
    onSuccess: invalidar,
  });
}

export interface EliminarRolInput {
  id: number;
  /** Rol al que mover los usuarios (segundo paso tras `409 ROLE_HAS_USERS`). */
  moveTo?: number;
  /** Usuarios actuales: el legado los necesita para emular `moveTo`. */
  usuarios?: UsuarioRol[];
}

export function useEliminarRol() {
  const token = useToken();
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async ({ id, moveTo, usuarios = [] }: EliminarRolInput): Promise<void> => {
      const qs = moveTo ? `?moveTo=${moveTo}` : "";
      const res = await fetchConSesion(`${BASE}/roles/${id}${qs}`, { method: "DELETE" }, token);
      if (!(await rutaNoExiste(res))) {
        if (!res.ok) await lanzarError(res);
        return;
      }
      // compatibilidad hasta desplegar fase 3 backend: `delete-role` rechaza con 400 si
      // hay usuarios; con `moveTo` se reasignan uno a uno antes de borrar
      if (usuarios.length && !moveTo) {
        throw new ErrorRoles("El rol tiene usuarios asignados; indica a qué rol moverlos.", 409, "ROLE_HAS_USERS", undefined, usuarios);
      }
      if (moveTo) {
        for (const u of usuarios) {
          const a = await fetchConSesion(`${BASE}/assign-user-role`, { method: "POST", body: JSON.stringify({ id_usuario: u.id, id_rol: moveTo }) }, token);
          if (!a.ok) await lanzarError(a);
          const q = await fetchConSesion(`${BASE}/remove-user-role`, { method: "POST", body: JSON.stringify({ id_usuario: u.id, id_rol: id }) }, token);
          if (!q.ok && q.status !== 404) await lanzarError(q);
        }
      }
      const r = await fetchConSesion(`${BASE}/delete-role/${id}`, { method: "DELETE" }, token);
      if (r.status === 400) {
        const body = await r.clone().json().catch(() => null);
        if (typeof body?.error === "string" && /usuarios asignados/i.test(body.error)) {
          throw new ErrorRoles(body.error, 409, "ROLE_HAS_USERS", undefined, usuarios);
        }
      }
      if (!r.ok) await lanzarError(r);
    },
    onSettled: invalidar,
  });
}

// ───────────────────────── URL ↔ parámetros ─────────────────────────

const FLAGS: FlagRol[] = ["sensibles", "sin_usuarios"];
const TABS: TabRol[] = ["permisos", "usuarios", "uso", "historial"];

function leerParams(sp: URLSearchParams): RolesParams {
  const plat = sp.get("plat");
  return {
    q: sp.get("q") ?? "",
    plat: plat != null && /^\d+$/.test(plat) ? Number(plat) : null,
    flags: (sp.get("flags") ?? "").split(",").filter((f): f is FlagRol => FLAGS.includes(f as FlagRol)),
  };
}

/**
 * Filtros de la lista leídos de la URL (`?q&plat&flags`) y función para
 * cambiarlos con `router.replace`. Expone `extra` para `id`, `tab` y `vista`.
 */
export function useParamsRoles() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const params = useMemo(() => leerParams(new URLSearchParams(sp.toString())), [sp]);

  const escribir = useCallback(
    (cambios: Partial<RolesParams>, extra?: Record<string, string | null>) => {
      const siguiente = { ...params, ...cambios };
      const qs = new URLSearchParams();
      if (siguiente.q) qs.set("q", siguiente.q);
      if (siguiente.plat != null) qs.set("plat", String(siguiente.plat));
      if (siguiente.flags.length) qs.set("flags", siguiente.flags.join(","));
      // Parámetros ajenos a los filtros se conservan salvo que se pidan cambiar
      for (const k of ["id", "tab", "vista"]) {
        const v = extra && k in extra ? extra[k] : sp.get(k);
        if (v) qs.set(k, v);
      }
      const cadena = qs.toString();
      router.replace(cadena ? `${pathname}?${cadena}` : pathname, { scroll: false });
    },
    [params, sp, router, pathname],
  );

  const tab = sp.get("tab") as TabRol | null;
  return {
    params,
    setParams: escribir,
    limpiar: () => escribir({ ...PARAMS_POR_DEFECTO }),
    hayFiltros: Boolean(params.q) || params.plat != null || params.flags.length > 0,
    idSeleccionado: (() => {
      const v = sp.get("id");
      return v && /^\d+$/.test(v) ? Number(v) : null;
    })(),
    tab: tab && TABS.includes(tab) ? tab : ("permisos" as TabRol),
    vista: sp.get("vista") === "matriz" ? ("matriz" as const) : ("lista" as const),
  };
}

/** Pestaña del detalle en la URL (`?tab=`), válida en el split view y en la ruta propia. */
export function useTabRol(): [TabRol, (t: TabRol) => void] {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const actual = sp.get("tab") as TabRol | null;
  const tab = actual && TABS.includes(actual) ? actual : "permisos";
  const setTab = useCallback(
    (t: TabRol) => {
      const qs = new URLSearchParams(sp.toString());
      if (t === "permisos") qs.delete("tab");
      else qs.set("tab", t);
      const cadena = qs.toString();
      router.replace(cadena ? `${pathname}?${cadena}` : pathname, { scroll: false });
    },
    [sp, router, pathname],
  );
  return [tab, setTab];
}
