"use client";

/**
 * Capa de datos de Usuarios (fase 2): tipos del contrato
 * (docs/sistema-rediseno-contrato.md §2), hooks react-query y sincronización
 * de los filtros con la URL.
 *
 * Mientras el backend de fase 2 no esté desplegado, `GET /users` responde 404:
 * entonces se cae a `get-all-users` y se filtra/ordena/pagina en el cliente.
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

export interface RolUsuario {
  id: number;
  name: string;
  /** Slug de plataforma (contrato nuevo). */
  platform?: string | null;
  /** Área dueña del rol (viene del endpoint legado). */
  area?: string | null;
}

export interface Usuario {
  id: number;
  employeeId: number;
  username: string;
  name: string;
  email: string | null;
  phone: string | null;
  position: string | null;
  area: RefNombre | null;
  boss: RefNombre | null;
  hireDate: string | null;
  userType: RefNombre | null;
  contractType: (RefNombre & { accrues: boolean }) | null;
  active: boolean;
  marksAttendance: boolean;
  passwordPending: boolean;
  lastAccess: string | null;
  roles: RolUsuario[];
  createdAt?: string | null;
  subordinatesCount?: number;
}

export interface Facetas {
  areas: (RefNombre & { count: number })[];
  roles: (RefNombre & { count: number })[];
  status: { active: number; inactive: number };
}

export interface UsuariosRespuesta {
  items: Usuario[];
  total: number;
  page: number;
  limit: number;
  facets?: Facetas;
  /** true cuando los datos salieron del endpoint legado (filtrado en cliente). */
  legado?: boolean;
}

export interface UsuarioInput {
  employeeId?: number;
  name: string;
  username: string;
  email?: string | null;
  phone: string;
  // Obligatorios (estado fase 2 backend, desviación 1): el jefe enruta las
  // solicitudes y la fecha de contrato calcula las vacaciones
  position: string;
  areaId: number;
  bossId: number;
  hireDate: string;
  userTypeId: number;
  contractTypeId: number;
  active: boolean;
  marksAttendance: boolean;
  roleIds: number[];
}

export type ScopeBusqueda = "all" | "name" | "username" | "phone" | "email";
export type EstadoFiltro = "active" | "inactive" | "all";
export type FlagFiltro = "no_email" | "no_phone" | "pwd_pending";
export type OrdenLista = "name" | "area" | "lastAccess" | "createdAt";

export interface UsuariosParams {
  q: string;
  scope: ScopeBusqueda;
  area: number | null;
  role: number | null;
  status: EstadoFiltro;
  flags: FlagFiltro[];
  sort: OrdenLista;
  dir: "asc" | "desc";
  page: number;
  limit: 25 | 50 | 100;
}

export const PARAMS_POR_DEFECTO: UsuariosParams = {
  q: "",
  scope: "all",
  area: null,
  role: null,
  status: "active",
  flags: [],
  sort: "name",
  dir: "asc",
  page: 1,
  limit: 25,
};

// Catálogos para filtros y formulario
export interface RolCatalogo {
  id: number;
  name: string;
  area: string | null;
  platform?: string | null;
  description?: string | null;
}
export interface TipoUsuarioCatalogo {
  id: number;
  name: string;
}
export interface TipoContratacionCatalogo {
  id: number;
  name: string;
  accrues: boolean;
  note: string | null;
}
export interface JefeCatalogo {
  id: number;
  name: string;
  area: string | null;
}
export interface CatalogosUsuario {
  roles: RolCatalogo[];
  areas: RefNombre[];
  tiposUsuario: TipoUsuarioCatalogo[];
  tiposContratacion: TipoContratacionCatalogo[];
  jefes: JefeCatalogo[];
}

/** Error con `details.{campo}` del backend (400 de validación). */
export class ErrorUsuarios extends ApiError {
  details?: Record<string, string>;
  constructor(message: string, status: number, code?: string, details?: Record<string, string>) {
    super(message, status, code);
    this.name = "ErrorUsuarios";
    this.details = details;
  }
}

const BASE = "/api/userAdministration";

// ───────────────────────── Utilidades ─────────────────────────

/**
 * Solo se muestra como correo lo que tiene forma de correo: hay fichas con el
 * literal "Sin correo" en esa columna, que bloqueaba un `<input type="email">`.
 */
export function correoMostrable(v: unknown): string {
  const t = String(v ?? "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) ? t : "";
}

async function lanzarError(res: Response): Promise<never> {
  let code: string | undefined;
  let details: Record<string, string> | undefined;
  try {
    const body = await res.clone().json();
    code = body?.code;
    if (body?.details && typeof body.details === "object") details = body.details;
  } catch {
    /* sin JSON */
  }
  throw new ErrorUsuarios(await leerError(res), res.status, code, details);
}

/** Normaliza una fila del endpoint legado `get-all-users` al tipo del contrato. */
function desdeLegado(row: any): Usuario {
  const roles: RolUsuario[] = Array.isArray(row.roles)
    ? row.roles.map((r: any) => ({
        id: Number(r.id_rol ?? r.idRol ?? r.id),
        name: r.nombreRol ?? r.name ?? "",
        platform: r.platform ?? null,
        area: r.area ?? null,
      }))
    : [];
  const areaId = row.area?.id ?? row.area;
  const jefeId = row.boss?.id ?? row.bossId ?? row.jefe;
  const tipoUsuarioId = row.userType?.id ?? row.userTypeId ?? row.tipoUsuario;
  const tipoContratacionId = row.contractType?.id ?? row.contractTypeId ?? row.tipoContratacion;
  return {
    id: Number(row.id),
    employeeId: Number(row.employeeId ?? row.id),
    username: row.username ?? row.nombreUsuario ?? "",
    name: row.name ?? row.nombre ?? "",
    email: correoMostrable(row.email ?? row.correo) || null,
    phone: row.phone ? String(row.phone) : null,
    position: row.position ?? row.puesto ?? null,
    area: areaId ? { id: Number(areaId), name: row.area?.name ?? row.nombreArea ?? "" } : null,
    boss: jefeId ? { id: Number(jefeId), name: row.boss?.name ?? row.nombreJefe ?? "" } : null,
    hireDate: row.hireDate ?? row.fechaContrato ?? null,
    userType: tipoUsuarioId ? { id: Number(tipoUsuarioId), name: row.userType?.name ?? row.nombreTipoUsuario ?? "" } : null,
    contractType: tipoContratacionId
      ? {
          id: Number(tipoContratacionId),
          name: row.contractType?.name ?? row.nombreTipoContratacion ?? "",
          accrues: row.contractType?.accrues ?? row.acumulaVacaciones !== false,
        }
      : null,
    active: row.active ?? (row.estado === 1 || row.estado === true),
    marksAttendance: row.marksAttendance ?? (row.marcaAsistencia !== false && row.marcaAsistencia !== 0),
    passwordPending: Boolean(row.passwordPending),
    lastAccess: row.lastAccess ?? row.ultimoAcceso ?? null,
    roles,
    createdAt: row.createdAt ?? null,
    subordinatesCount: row.subordinatesCount,
  };
}

/** El contrato nuevo ya trae la forma final; solo se asegura tipado defensivo. */
function desdeContrato(item: any): Usuario {
  return desdeLegado(item);
}

function textoBusqueda(u: Usuario, scope: ScopeBusqueda): string {
  switch (scope) {
    case "name": return normalizar(u.name);
    case "username": return normalizar(u.username);
    case "phone": return normalizar(u.phone);
    case "email": return normalizar(u.email);
    default: return [u.name, u.username, u.phone, u.email].map(normalizar).join(" ");
  }
}

/** Filtra, ordena y pagina en cliente (solo cuando no hay `GET /users`). */
export function filtrarLocal(todos: Usuario[], p: UsuariosParams): UsuariosRespuesta {
  const q = normalizar(p.q);
  const porTexto = q ? todos.filter((u) => textoBusqueda(u, p.scope).includes(q)) : todos;
  const porEstado = porTexto.filter((u) =>
    p.status === "all" ? true : p.status === "active" ? u.active : !u.active,
  );

  // Facetas sobre lo que ya pasó texto+estado (antes de área/rol para poder cambiar de chip)
  const cuentaAreas = new Map<number, RefNombre & { count: number }>();
  const cuentaRoles = new Map<number, RefNombre & { count: number }>();
  for (const u of porEstado) {
    if (u.area) {
      const a = cuentaAreas.get(u.area.id) ?? { ...u.area, count: 0 };
      a.count++;
      cuentaAreas.set(u.area.id, a);
    }
    for (const r of u.roles) {
      const x = cuentaRoles.get(r.id) ?? { id: r.id, name: r.name, count: 0 };
      x.count++;
      cuentaRoles.set(r.id, x);
    }
  }

  let lista = porEstado;
  if (p.area != null) lista = lista.filter((u) => u.area?.id === p.area);
  if (p.role != null) lista = lista.filter((u) => u.roles.some((r) => r.id === p.role));
  if (p.flags.includes("no_email")) lista = lista.filter((u) => !u.email);
  if (p.flags.includes("no_phone")) lista = lista.filter((u) => !u.phone);
  if (p.flags.includes("pwd_pending")) lista = lista.filter((u) => u.passwordPending);

  const signo = p.dir === "desc" ? -1 : 1;
  const cmpTexto = (a: string, b: string) => a.localeCompare(b, "es", { sensitivity: "base" });
  lista = [...lista].sort((a, b) => {
    switch (p.sort) {
      case "area": return signo * cmpTexto(a.area?.name ?? "", b.area?.name ?? "") || cmpTexto(a.name, b.name);
      case "lastAccess": return signo * ((Date.parse(a.lastAccess ?? "") || 0) - (Date.parse(b.lastAccess ?? "") || 0));
      case "createdAt": return signo * (a.id - b.id);
      default: return signo * cmpTexto(a.name, b.name);
    }
  });

  const total = lista.length;
  const inicio = (p.page - 1) * p.limit;
  return {
    items: lista.slice(inicio, inicio + p.limit),
    total,
    page: p.page,
    limit: p.limit,
    legado: true,
    facets: {
      areas: [...cuentaAreas.values()].sort((a, b) => cmpTexto(a.name, b.name)),
      roles: [...cuentaRoles.values()].sort((a, b) => cmpTexto(a.name, b.name)),
      status: {
        active: porTexto.filter((u) => u.active).length,
        inactive: porTexto.filter((u) => !u.active).length,
      },
    },
  };
}

function aQuery(p: UsuariosParams): string {
  const qs = new URLSearchParams();
  if (p.q) qs.set("q", p.q);
  if (p.scope !== "all") qs.set("scope", p.scope);
  if (p.area != null) qs.set("area", String(p.area));
  if (p.role != null) qs.set("role", String(p.role));
  qs.set("status", p.status);
  if (p.flags.length) qs.set("flags", p.flags.join(","));
  qs.set("sort", p.sort);
  qs.set("dir", p.dir);
  qs.set("page", String(p.page));
  qs.set("limit", String(p.limit));
  return qs.toString();
}

/**
 * Cuerpo para create/update. Manda los nombres del contrato y, además, los
 * alias que entiende el controlador actual.
 * // compatibilidad hasta desplegar fase 2 backend
 */
function aCuerpoBackend(input: UsuarioInput) {
  return {
    ...input,
    email: (input.email ?? "").trim(), // vacío = borrar el correo; undefined lo dejaría intacto
    // alias legados
    user: input.username,
    area: input.areaId,
    roles: input.roleIds,
    status: input.active,
    marcaAsistencia: input.marksAttendance,
    tipoContratacion: input.contractTypeId,
    fechaContrato: input.hireDate,
    tipoUsuario: input.userTypeId,
    jefe: input.bossId,
    puesto: input.position,
  };
}

/** Convierte una ficha en el input que espera el backend (para reactivar por `update-user`). */
export function aInput(u: Usuario): UsuarioInput {
  return {
    name: u.name,
    username: u.username,
    email: u.email ?? "",
    phone: u.phone ?? "",
    position: u.position ?? "",
    areaId: u.area?.id ?? 0,
    bossId: u.boss?.id ?? 0,
    hireDate: u.hireDate ?? "",
    userTypeId: u.userType?.id ?? 0,
    contractTypeId: u.contractType?.id ?? 1,
    active: u.active,
    marksAttendance: u.marksAttendance,
    roleIds: u.roles.map((r) => r.id),
  };
}

// ───────────────────────── Fetchers ─────────────────────────

async function fetchLegado(token: string): Promise<Usuario[]> {
  const res = await fetchConSesion(`${BASE}/get-all-users`, {}, token);
  // El legado devuelve 404 cuando la tabla está vacía: no es un error
  if (res.status === 404) return [];
  if (!res.ok) await lanzarError(res);
  const data = await res.json();
  return Array.isArray(data) ? data.map(desdeLegado) : [];
}

async function fetchLista(token: string, p: UsuariosParams, legado: () => Promise<Usuario[]>): Promise<UsuariosRespuesta> {
  const res = await fetchConSesion(`${BASE}/users?${aQuery(p)}`, {}, token);
  if (res.status === 404) {
    // compatibilidad hasta desplegar fase 2 backend
    return filtrarLocal(await legado(), p);
  }
  if (!res.ok) await lanzarError(res);
  const data = await res.json();
  if (Array.isArray(data)) return filtrarLocal(data.map(desdeLegado), p);
  return {
    items: (data.items ?? []).map(desdeContrato),
    total: Number(data.total ?? res.headers.get("X-Total-Count") ?? 0),
    page: Number(data.page ?? p.page),
    limit: Number(data.limit ?? p.limit) as UsuariosParams["limit"],
    facets: data.facets,
  };
}

async function fetchDetalle(token: string, id: number, legado: () => Promise<Usuario[]>): Promise<Usuario> {
  const res = await fetchConSesion(`${BASE}/users/${id}`, {}, token);
  if (res.status === 404) {
    // Con el backend nuevo, 404 trae `code: NOT_FOUND`; sin código es que la ruta no existe
    const body = await res.clone().json().catch(() => null);
    if (body?.code === "NOT_FOUND") throw new ErrorUsuarios("Usuario no encontrado", 404, "NOT_FOUND");
    // compatibilidad hasta desplegar fase 2 backend
    const u = (await legado()).find((x) => x.id === id);
    if (!u) throw new ErrorUsuarios("Usuario no encontrado", 404, "NOT_FOUND");
    return u;
  }
  if (!res.ok) await lanzarError(res);
  return desdeContrato(await res.json());
}

async function fetchCatalogos(token: string, legado: () => Promise<Usuario[]>): Promise<CatalogosUsuario> {
  const pedir = async (ruta: string) => {
    const res = await fetchConSesion(`${BASE}/${ruta}`, {}, token);
    if (!res.ok) await lanzarError(res);
    const d = await res.json();
    return Array.isArray(d) ? d : [];
  };
  const [roles, areas, tiposUsuario, tiposContratacion, usuarios] = await Promise.all([
    pedir("get-all-roles"),
    pedir("get-all-areas"),
    pedir("get-user-types"),
    pedir("get-contract-types"),
    legado(),
  ]);
  return {
    roles: roles.map((r: any) => ({
      id: Number(r.id),
      name: r.nombreRol ?? r.name ?? "",
      area: r.area ?? null,
      platform: r.platform ?? null,
      description: r.description ?? r.descripcion ?? null,
    })),
    areas: areas.map((a: any) => ({ id: Number(a.id), name: a.nombre ?? a.name ?? "" })),
    tiposUsuario: tiposUsuario.map((t: any) => ({ id: Number(t.id), name: t.nombre ?? t.name ?? "" })),
    tiposContratacion: tiposContratacion.map((t: any) => ({
      id: Number(t.id),
      name: t.nombre ?? t.name ?? "",
      accrues: Boolean(t.acumulaVacaciones ?? t.accrues),
      note: t.nota ?? t.note ?? null,
    })),
    // Jefes posibles = usuarios activos
    jefes: usuarios
      .filter((u) => u.active)
      .map((u) => ({ id: u.id, name: u.name, area: u.area?.name ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" })),
  };
}

// ───────────────────────── Claves de caché ─────────────────────────

export const clavesUsuarios = {
  todo: ["usuarios"] as const,
  legado: ["usuarios", "legado"] as const,
  lista: (p: UsuariosParams) => ["usuarios", "lista", p] as const,
  detalle: (id: number) => ["usuarios", "detalle", id] as const,
  catalogos: ["usuarios", "catalogos"] as const,
};

function useToken(): string | undefined {
  const { data } = useSession();
  return data?.user?.accessToken;
}

/** Devuelve una función que carga el listado legado una sola vez por sesión de caché. */
function useLegado(token?: string) {
  const qc = useQueryClient();
  return useCallback(
    () =>
      qc.fetchQuery({
        queryKey: clavesUsuarios.legado,
        queryFn: () => fetchLegado(token!),
        staleTime: 30_000,
      }),
    [qc, token],
  );
}

// ───────────────────────── Hooks de lectura ─────────────────────────

export function useUsuarios(params: UsuariosParams) {
  const token = useToken();
  const legado = useLegado(token);
  return useQuery({
    queryKey: clavesUsuarios.lista(params),
    queryFn: () => fetchLista(token!, params, legado),
    enabled: Boolean(token),
    placeholderData: keepPreviousData,
  });
}

export function useUsuario(id: number | null) {
  const token = useToken();
  const qc = useQueryClient();
  const legado = useLegado(token);
  return useQuery({
    queryKey: clavesUsuarios.detalle(id ?? 0),
    queryFn: () => fetchDetalle(token!, id!, legado),
    enabled: Boolean(token) && id != null && id > 0,
    // Mientras llega el detalle, se muestra lo que ya hay en alguna lista cargada
    placeholderData: () => {
      if (id == null) return undefined;
      for (const [, data] of qc.getQueriesData<UsuariosRespuesta>({ queryKey: ["usuarios", "lista"] })) {
        const u = data?.items?.find((x) => x.id === id);
        if (u) return u;
      }
      return undefined;
    },
  });
}

export function useCatalogosUsuario(habilitado = true) {
  const token = useToken();
  const legado = useLegado(token);
  return useQuery({
    queryKey: clavesUsuarios.catalogos,
    queryFn: () => fetchCatalogos(token!, legado),
    enabled: Boolean(token) && habilitado,
    staleTime: 5 * 60_000,
  });
}

// ───────────────────────── Mutaciones ─────────────────────────

function useInvalidar() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: clavesUsuarios.todo });
}

export interface ResultadoCrear {
  /** id del nuevo usuario (el legado solo devuelve `employeeId`). */
  id: number | null;
  usuario: Usuario | null;
  message: string;
  whatsappSent?: boolean;
  emailSent?: boolean;
  temporaryPassword?: string;
}

export function useCrearUsuario() {
  const token = useToken();
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async (input: UsuarioInput): Promise<ResultadoCrear> => {
      const res = await fetchConSesion(`${BASE}/create-user`, { method: "POST", body: JSON.stringify(aCuerpoBackend(input)) }, token);
      if (!res.ok) await lanzarError(res);
      const d = await res.json();
      const id = Number(d?.id ?? d?.employeeId);
      return {
        id: Number.isInteger(id) && id > 0 ? id : null,
        usuario: d && d.id && d.username ? desdeContrato(d) : null,
        message: d?.message ?? "Usuario creado.",
        whatsappSent: d?.whatsappSent,
        emailSent: d?.emailSent,
        temporaryPassword: d?.temporaryPassword,
      };
    },
    onSuccess: invalidar,
  });
}

export function useActualizarUsuario() {
  const token = useToken();
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async ({ id, input }: { id: number; input: UsuarioInput }): Promise<Usuario | null> => {
      const res = await fetchConSesion(`${BASE}/update-user/${id}`, { method: "PUT", body: JSON.stringify(aCuerpoBackend(input)) }, token);
      if (!res.ok) await lanzarError(res);
      const d = await res.json();
      return d && d.id ? desdeContrato(d) : null;
    },
    onSuccess: invalidar,
  });
}

export function useCambiarEstado() {
  const token = useToken();
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async ({ usuario, active }: { usuario: Usuario; active: boolean }) => {
      let res = await fetchConSesion(`${BASE}/users/${usuario.id}/status`, { method: "PUT", body: JSON.stringify({ active }) }, token);
      if (res.status === 404) {
        // compatibilidad hasta desplegar fase 2 backend: desactivar = delete-user;
        // reactivar = update-user con la ficha completa y status true
        res = active
          ? await fetchConSesion(`${BASE}/update-user/${usuario.id}`, {
              method: "PUT",
              body: JSON.stringify(aCuerpoBackend({ ...aInput(usuario), active: true })),
            }, token)
          : await fetchConSesion(`${BASE}/delete-user/${usuario.id}`, { method: "PUT" }, token);
      }
      if (!res.ok) await lanzarError(res);
      const d = await res.json().catch(() => ({}));
      return (d?.message as string | undefined) ?? (active ? "Cuenta activada." : "Cuenta desactivada.");
    },
    onSuccess: invalidar,
  });
}

export interface ResultadoEnlace {
  message: string;
  usuario?: string;
  whatsappSent: boolean;
  emailSent: boolean;
  expiresAt?: string;
  /** Solo cuando no llegó por ningún canal: para pasarlo a mano. */
  link?: string;
}

export function useResetEnlace() {
  const token = useToken();
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async (id: number): Promise<ResultadoEnlace> => {
      const res = await fetchConSesion(`${BASE}/reset-password`, { method: "PUT", body: JSON.stringify({ id_usuario: id }) }, token);
      if (!res.ok) await lanzarError(res);
      const d = await res.json();
      return {
        message: d?.message ?? "Enlace enviado.",
        usuario: d?.usuario,
        whatsappSent: Boolean(d?.whatsappSent),
        emailSent: Boolean(d?.emailSent),
        expiresAt: d?.expiresAt,
        link: d?.link,
      };
    },
    onSuccess: invalidar,
  });
}

export interface ResultadoClaveTemporal {
  message: string;
  usuario: string;
  password: string;
  whatsappSent: boolean;
  enlacesAnulados: number;
}

export function useClaveTemporal() {
  const token = useToken();
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async ({ id, password }: { id: number; password: string }): Promise<ResultadoClaveTemporal> => {
      const res = await fetchConSesion(`${BASE}/set-temp-password`, { method: "PUT", body: JSON.stringify({ id_usuario: id, password }) }, token);
      if (!res.ok) await lanzarError(res);
      const d = await res.json();
      return {
        message: d?.message ?? "Contraseña temporal asignada.",
        usuario: d?.usuario ?? "",
        password,
        whatsappSent: Boolean(d?.whatsappSent),
        enlacesAnulados: Number(d?.enlacesAnulados ?? 0),
      };
    },
    onSuccess: invalidar,
  });
}

// ───────────────────────── URL ↔ parámetros ─────────────────────────

const SCOPES: ScopeBusqueda[] = ["all", "name", "username", "phone", "email"];
const ESTADOS: EstadoFiltro[] = ["active", "inactive", "all"];
const FLAGS: FlagFiltro[] = ["no_email", "no_phone", "pwd_pending"];
const ORDENES: OrdenLista[] = ["name", "area", "lastAccess", "createdAt"];

function leerParams(sp: URLSearchParams): UsuariosParams {
  const entero = (v: string | null) => (v && /^\d+$/.test(v) ? Number(v) : null);
  const scope = sp.get("scope") as ScopeBusqueda | null;
  const status = sp.get("status") as EstadoFiltro | null;
  const sort = sp.get("sort") as OrdenLista | null;
  const limit = entero(sp.get("limit"));
  return {
    q: sp.get("q") ?? "",
    scope: scope && SCOPES.includes(scope) ? scope : "all",
    area: entero(sp.get("area")),
    role: entero(sp.get("role")),
    status: status && ESTADOS.includes(status) ? status : "active",
    flags: (sp.get("flags") ?? "").split(",").filter((f): f is FlagFiltro => FLAGS.includes(f as FlagFiltro)),
    sort: sort && ORDENES.includes(sort) ? sort : "name",
    dir: sp.get("dir") === "desc" ? "desc" : "asc",
    page: Math.max(1, entero(sp.get("page")) ?? 1),
    limit: limit === 50 || limit === 100 ? limit : 25,
  };
}

/**
 * Filtros de la lista leídos de la URL (`?q&scope&area&role&status&flags&sort&dir&page&limit`)
 * y función para cambiarlos con `router.replace` (sin scroll). Cambiar un filtro
 * vuelve a la página 1. También expone `extra` para `id` y `vista`.
 */
export function useParamsUsuarios() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const params = useMemo(() => leerParams(new URLSearchParams(sp.toString())), [sp]);

  const escribir = useCallback(
    (cambios: Partial<UsuariosParams>, extra?: Record<string, string | null>) => {
      const siguiente = { ...params, ...cambios };
      const tocaFiltro = Object.keys(cambios).some((k) => k !== "page");
      if (tocaFiltro && cambios.page === undefined) siguiente.page = 1;

      const qs = new URLSearchParams();
      if (siguiente.q) qs.set("q", siguiente.q);
      if (siguiente.scope !== "all") qs.set("scope", siguiente.scope);
      if (siguiente.area != null) qs.set("area", String(siguiente.area));
      if (siguiente.role != null) qs.set("role", String(siguiente.role));
      if (siguiente.status !== "active") qs.set("status", siguiente.status);
      if (siguiente.flags.length) qs.set("flags", siguiente.flags.join(","));
      if (siguiente.sort !== "name") qs.set("sort", siguiente.sort);
      if (siguiente.dir !== "asc") qs.set("dir", siguiente.dir);
      if (siguiente.page > 1) qs.set("page", String(siguiente.page));
      if (siguiente.limit !== 25) qs.set("limit", String(siguiente.limit));
      // Parámetros ajenos a los filtros (id seleccionado, vista) se conservan salvo que se pidan cambiar
      for (const k of ["id", "vista"]) {
        const v = extra && k in extra ? extra[k] : sp.get(k);
        if (v) qs.set(k, v);
      }
      const cadena = qs.toString();
      router.replace(cadena ? `${pathname}?${cadena}` : pathname, { scroll: false });
    },
    [params, sp, router, pathname],
  );

  const hayFiltros =
    Boolean(params.q) || params.area != null || params.role != null || params.status !== "active" || params.flags.length > 0;

  return {
    params,
    setParams: escribir,
    limpiar: () => escribir({ ...PARAMS_POR_DEFECTO }),
    hayFiltros,
    idSeleccionado: (() => {
      const v = sp.get("id");
      return v && /^\d+$/.test(v) ? Number(v) : null;
    })(),
    vista: sp.get("vista") === "tabla" ? ("tabla" as const) : ("dividida" as const),
  };
}
