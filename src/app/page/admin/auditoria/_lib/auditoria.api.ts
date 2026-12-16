"use client";

/**
 * Capa de datos de Auditoría (fase 4): tipos del contrato
 * (docs/sistema-rediseno-contrato.md §4), hooks react-query y sincronización
 * de los filtros con la URL.
 *
 * Mientras el backend de fase 4 no esté desplegado, `GET /events` responde 404
 * sin `code`: entonces se cae a `get-audit` (legado) y se filtra/pagina en el cliente.
 */
import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, subMonths } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { ApiError, fetchConSesion, leerError } from "@/lib/api";
import { normalizar } from "@/components/system";
import { ZONA } from "../../usuarios/_lib/formato";

// ───────────────────────── Tipos del contrato ─────────────────────────

export type ResultadoEvento = "ok" | "denied" | "validation" | "error";
export type TipoActor = "user" | "system" | "api_key" | "anonymous";

export interface ActorEvento {
  type: TipoActor;
  id: number | null;
  name: string | null;
  /** Nombres de los roles en el momento del evento. */
  roles: string[];
  area: string | null;
}

export interface EntidadEvento {
  type: string | null;
  id: string | null;
  label: string | null;
}

/** `{ campo: { from, to } }` solo de lo que cambió. */
export type CambiosEvento = Record<string, { from: unknown; to: unknown }>;

export interface EventoAuditoria {
  /** BIGINT en BD: se maneja como texto para la URL. */
  id: string;
  /** ISO UTC. */
  ts: string;
  requestId: string | null;
  actor: ActorEvento;
  module: string;
  action: string;
  actionLabel: string;
  result: ResultadoEvento;
  /** HTTP status de la respuesta auditada (si lo manda el backend). */
  statusCode: number | null;
  entity: EntidadEvento;
  subjectId: number | null;
  /** Nombre del empleado afectado (si el backend lo resuelve). */
  subjectName: string | null;
  summary: string | null;
  changes: CambiosEvento | null;
  /** Solo con AUDIT:ALL. */
  ip?: string | null;
  userAgent?: string | null;
  platform: string | null;
  route: string | null;
  /** true cuando la fila salió de `get-audit` (legado). */
  legado?: boolean;
}

export interface PaginaEventos {
  items: EventoAuditoria[];
  nextCursor: string | null;
  total: number;
  legado?: boolean;
}

export interface AccionCatalogo {
  module: string;
  action: string;
  label: string;
}

export type RangoFecha = "hoy" | "ayer" | "7d" | "30d" | "mes" | "mes_anterior" | "custom" | "todo";
export type ResultadoFiltro = "all" | "denied";
export type FormatoExportacion = "xlsx" | "csv";

/** `"123"` (usuario), `"sistema"`, `"api"` o `"anonimo"`. */
export type ActorFiltro = string;

export interface AuditoriaParams {
  rango: RangoFecha;
  /** `yyyy-MM-dd` en Tegucigalpa; solo con `rango=custom`. */
  desde: string | null;
  hasta: string | null;
  actor: ActorFiltro | null;
  modulos: string[];
  accion: string | null;
  entidad: { type: string; id: string } | null;
  sujeto: number | null;
  q: string;
  resultado: ResultadoFiltro;
  /** true = ocultar marcajes del reloj (`hideNoise=1`). */
  ruido: boolean;
}

export const PARAMS_POR_DEFECTO: AuditoriaParams = {
  rango: "7d",
  desde: null,
  hasta: null,
  actor: null,
  modulos: [],
  accion: null,
  entidad: null,
  sujeto: null,
  q: "",
  resultado: "all",
  ruido: true,
};

export const LIMITE_PAGINA = 50;

/** Error de la pantalla; `code: "SIN_BACKEND"` cuando la ruta aún no existe. */
export class ErrorAuditoria extends ApiError {
  constructor(message: string, status: number, code?: string) {
    super(message, status, code);
    this.name = "ErrorAuditoria";
  }
}

const BASE = "/api/audit";

// ───────────────────────── Utilidades ─────────────────────────

async function lanzarError(res: Response): Promise<never> {
  let code: string | undefined;
  try {
    code = (await res.clone().json())?.code;
  } catch {
    /* sin JSON */
  }
  throw new ErrorAuditoria(await leerError(res), res.status, code);
}

/**
 * La auditoría nueva aún no está disponible: 404 sin `code: NOT_FOUND` (ruta
 * sin desplegar) o `503 { code: AUDIT_NOT_READY }` (migración 021 pendiente).
 */
async function rutaNoExiste(res: Response): Promise<boolean> {
  if (res.status !== 404 && res.status !== 503) return false;
  const body = await res.clone().json().catch(() => null);
  if (res.status === 503) return body?.code === "AUDIT_NOT_READY";
  return body?.code !== "NOT_FOUND";
}

async function leerJson<T>(res: Response): Promise<T> {
  if (!res.ok) await lanzarError(res);
  return (await res.json()) as T;
}

const RESULTADOS: ResultadoEvento[] = ["ok", "denied", "validation", "error"];
const TIPOS_ACTOR: TipoActor[] = ["user", "system", "api_key", "anonymous"];

function rolesDe(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((r) => (typeof r === "string" ? r : r && typeof r === "object" ? String((r as any).name ?? (r as any).nombre ?? "") : ""))
    .filter(Boolean);
}

/** Item del contrato → tipo interno (tipado defensivo). */
function desdeContrato(e: any): EventoAuditoria {
  const actor = e.actor ?? {};
  const entity = e.entity ?? {};
  const tipo = TIPOS_ACTOR.includes(actor.type) ? (actor.type as TipoActor) : "user";
  const result = RESULTADOS.includes(e.result) ? (e.result as ResultadoEvento) : "ok";
  return {
    id: String(e.id),
    ts: typeof e.ts === "string" ? e.ts : new Date(e.ts).toISOString(),
    requestId: e.requestId ?? e.request_id ?? null,
    actor: {
      type: tipo,
      id: actor.id != null ? Number(actor.id) : null,
      name: actor.name ?? null,
      roles: rolesDe(actor.roles),
      area: actor.area ?? null,
    },
    module: String(e.module ?? ""),
    action: String(e.action ?? ""),
    actionLabel: e.actionLabel ?? e.action ?? "",
    result,
    statusCode: e.statusCode != null ? Number(e.statusCode) : null,
    entity: {
      type: entity.type ?? null,
      id: entity.id != null ? String(entity.id) : null,
      label: entity.label ?? null,
    },
    subjectId: e.subjectId != null ? Number(e.subjectId) : null,
    subjectName: e.subjectName ?? null,
    summary: e.summary ?? null,
    changes: e.changes && typeof e.changes === "object" && !Array.isArray(e.changes) ? (e.changes as CambiosEvento) : null,
    ip: e.ip ?? undefined,
    userAgent: e.userAgent ?? undefined,
    platform: e.platform ?? null,
    route: e.route ?? null,
  };
}

/** Categoría del legado → módulo del contrato. */
function moduloLegado(categoria: unknown): string {
  const c = normalizar(String(categoria ?? ""));
  if (/auth|sesion|login/.test(c)) return "auth";
  if (/user|usuario/.test(c)) return "users";
  if (/rol/.test(c)) return "roles";
  if (/solicit|request|permiso/.test(c)) return "requests";
  if (/vacac/.test(c)) return "vacations";
  if (/asist|reloj|marcaje|attendance|biomet/.test(c)) return "attendance";
  return "attendance";
}

/**
 * Fila de `get-audit` (`{ id, action, description, performedBy, timestamp, category, ip }`)
 * → tipo nuevo. El legado manda la fecha sin zona: el servidor corre en UTC.
 * // compatibilidad hasta desplegar fase 4 backend
 */
function desdeLegado(row: any): EventoAuditoria {
  const ts = String(row.timestamp ?? "");
  const iso = /Z$|[+-]\d{2}:\d{2}$/.test(ts) ? ts : `${ts}Z`;
  return {
    id: String(row.id),
    ts: iso,
    requestId: null,
    actor: { type: row.performedBy ? "user" : "system", id: null, name: row.performedBy ?? null, roles: [], area: null },
    module: moduloLegado(row.category),
    action: String(row.action ?? ""),
    actionLabel: String(row.action ?? row.category ?? ""),
    result: "ok",
    statusCode: null,
    entity: { type: null, id: null, label: null },
    subjectId: null,
    subjectName: null,
    summary: row.description ?? null,
    changes: null,
    ip: row.ip ?? undefined,
    platform: null,
    route: null,
    legado: true,
  };
}

// ───────────────────────── Fechas ─────────────────────────

/** Medianoche de un día civil de Tegucigalpa, como instante UTC. */
function inicioDia(diaTgu: string): Date {
  return fromZonedTime(`${diaTgu}T00:00:00`, ZONA);
}

function diaTgu(d: Date): string {
  return formatInTimeZone(d, ZONA, "yyyy-MM-dd");
}

export interface VentanaFechas {
  /** ISO UTC o null (sin límite). */
  from: string | null;
  to: string | null;
}

/**
 * Convierte el atajo de rango (calculado en America/Tegucigalpa) en instantes
 * ISO UTC para el backend. `to` es exclusivo cuando el rango está cerrado.
 */
export function ventanaDeFechas(p: Pick<AuditoriaParams, "rango" | "desde" | "hasta">, ahora = new Date()): VentanaFechas {
  const hoy = diaTgu(ahora);
  switch (p.rango) {
    case "hoy":
      return { from: inicioDia(hoy).toISOString(), to: null };
    case "ayer":
      return { from: inicioDia(diaTgu(addDays(ahora, -1))).toISOString(), to: inicioDia(hoy).toISOString() };
    case "30d":
      return { from: inicioDia(diaTgu(addDays(ahora, -29))).toISOString(), to: null };
    case "mes":
      return { from: inicioDia(`${hoy.slice(0, 7)}-01`).toISOString(), to: null };
    case "mes_anterior": {
      const inicioMes = inicioDia(`${hoy.slice(0, 7)}-01`);
      const inicioAnterior = inicioDia(`${diaTgu(subMonths(inicioMes, 1)).slice(0, 7)}-01`);
      return { from: inicioAnterior.toISOString(), to: inicioMes.toISOString() };
    }
    case "custom": {
      const from = p.desde && esDia(p.desde) ? inicioDia(p.desde).toISOString() : null;
      const to = p.hasta && esDia(p.hasta) ? addDays(inicioDia(p.hasta), 1).toISOString() : null;
      return { from, to };
    }
    case "todo":
      return { from: null, to: null };
    default:
      return { from: inicioDia(diaTgu(addDays(ahora, -6))).toISOString(), to: null };
  }
}

const esDia = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

// ───────────────────────── Parámetros → query del API ─────────────────────────

const ACTORES_ESPECIALES: Record<string, TipoActor> = { sistema: "system", api: "api_key", anonimo: "anonymous" };

/** Query string para `/events` y `/export` (mismos filtros). */
export function aQueryApi(p: AuditoriaParams, extra?: Record<string, string | null | undefined>): string {
  const qs = new URLSearchParams();
  const { from, to } = ventanaDeFechas(p);
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  if (p.actor) {
    if (/^\d+$/.test(p.actor)) qs.set("actorId", p.actor);
    else if (ACTORES_ESPECIALES[p.actor]) qs.set("actorType", ACTORES_ESPECIALES[p.actor]);
  }
  if (p.modulos.length) qs.set("module", p.modulos.join(","));
  if (p.accion) qs.set("action", p.accion);
  if (p.entidad) {
    qs.set("entityType", p.entidad.type);
    qs.set("entityId", p.entidad.id);
  }
  if (p.sujeto != null) qs.set("subjectId", String(p.sujeto));
  if (p.q) qs.set("q", p.q);
  // "Solo denegados/errores": todo lo que no terminó bien
  if (p.resultado === "denied") qs.set("result", "denied,error,validation");
  qs.set("hideNoise", p.ruido ? "1" : "0");
  for (const [k, v] of Object.entries(extra ?? {})) if (v) qs.set(k, v);
  return qs.toString();
}

/** Filtra y pagina en cliente (solo con el legado). El cursor es el desplazamiento. */
export function filtrarLocal(todos: EventoAuditoria[], p: AuditoriaParams, cursor: string | null): PaginaEventos {
  const { from, to } = ventanaDeFechas(p);
  const q = normalizar(p.q);
  const actorTipo = p.actor && ACTORES_ESPECIALES[p.actor];
  const lista = todos.filter((e) => {
    const t = Date.parse(e.ts);
    if (from && t < Date.parse(from)) return false;
    if (to && t >= Date.parse(to)) return false;
    if (p.modulos.length && !p.modulos.includes(e.module)) return false;
    if (p.accion && e.action !== p.accion) return false;
    if (p.resultado === "denied" && e.result === "ok") return false;
    if (p.ruido && e.module === "attendance") return false;
    if (p.entidad && (e.entity.type !== p.entidad.type || e.entity.id !== p.entidad.id)) return false;
    if (p.sujeto != null && e.subjectId !== p.sujeto) return false;
    if (actorTipo && e.actor.type !== actorTipo) return false;
    if (p.actor && !actorTipo && String(e.actor.id) !== p.actor) return false;
    if (q && !normalizar([e.summary, e.actionLabel, e.actor.name, e.entity.label, e.ip].join(" ")).includes(q)) return false;
    return true;
  });
  const inicio = Math.max(0, Number(cursor) || 0);
  const fin = inicio + LIMITE_PAGINA;
  return {
    items: lista.slice(inicio, fin),
    nextCursor: fin < lista.length ? String(fin) : null,
    total: lista.length,
    legado: true,
  };
}

// ───────────────────────── Fetchers ─────────────────────────

type Legado = () => Promise<EventoAuditoria[]>;

async function fetchLegado(token: string): Promise<EventoAuditoria[]> {
  // compatibilidad hasta desplegar fase 4 backend
  const res = await fetchConSesion(`${BASE}/get-audit`, {}, token);
  if (res.status === 404) return [];
  const d = await leerJson<any>(res);
  return (Array.isArray(d) ? d : [])
    .map(desdeLegado)
    .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
}

async function fetchEventos(token: string, p: AuditoriaParams, cursor: string | null, legado: Legado): Promise<PaginaEventos> {
  const res = await fetchConSesion(`${BASE}/events?${aQueryApi(p, { cursor, limit: String(LIMITE_PAGINA) })}`, {}, token);
  if (await rutaNoExiste(res)) return filtrarLocal(await legado(), p, cursor); // compatibilidad hasta desplegar fase 4 backend
  const d = await leerJson<any>(res);
  if (Array.isArray(d)) return { items: d.map(desdeContrato), nextCursor: null, total: d.length };
  const items = (d.items ?? []).map(desdeContrato);
  return {
    items,
    nextCursor: d.nextCursor != null && d.nextCursor !== "" ? String(d.nextCursor) : null,
    total: Number(d.total ?? items.length),
  };
}

async function fetchEvento(token: string, id: string, enCache: () => EventoAuditoria | undefined, legado: Legado): Promise<EventoAuditoria> {
  const cacheado = enCache();
  if (cacheado) return cacheado;
  const res = await fetchConSesion(`${BASE}/events?id=${encodeURIComponent(id)}&limit=1&hideNoise=0`, {}, token);
  if (await rutaNoExiste(res)) {
    // compatibilidad hasta desplegar fase 4 backend
    const e = (await legado()).find((x) => x.id === id);
    if (!e) throw new ErrorAuditoria("Evento no encontrado", 404, "NOT_FOUND");
    return e;
  }
  const buscar = (d: any) => ((Array.isArray(d) ? d : d.items ?? []) as any[]).map(desdeContrato).find((x) => x.id === id);
  let e = buscar(await leerJson<any>(res));
  if (!e && /^\d+$/.test(id)) {
    // El backend no filtra por `id`, pero `cursor` es "id del último item" (exclusivo):
    // cursor = id + 1 con limit 1 devuelve exactamente este evento si existe y está en alcance
    const res2 = await fetchConSesion(`${BASE}/events?cursor=${BigInt(id) + BigInt(1)}&limit=25&hideNoise=0`, {}, token);
    if (res2.ok) e = buscar(await res2.json());
  }
  if (!e) throw new ErrorAuditoria("Evento no encontrado", 404, "NOT_FOUND");
  return e;
}

async function fetchCronologia(token: string, type: string, id: string): Promise<EventoAuditoria[]> {
  const res = await fetchConSesion(`${BASE}/entity/${encodeURIComponent(type)}/${encodeURIComponent(id)}`, {}, token);
  if (await rutaNoExiste(res)) throw new ErrorAuditoria("Disponible con la auditoría nueva", 404, "SIN_BACKEND");
  const d = await leerJson<any>(res);
  const items = Array.isArray(d) ? d : d.items ?? [];
  return items.map(desdeContrato).sort((a: EventoAuditoria, b: EventoAuditoria) => Date.parse(b.ts) - Date.parse(a.ts));
}

async function fetchAcciones(token: string): Promise<AccionCatalogo[]> {
  const res = await fetchConSesion(`${BASE}/actions`, {}, token);
  if (await rutaNoExiste(res)) return []; // sin catálogo el filtro Acción se deshabilita
  const d = await leerJson<any>(res);
  const items = Array.isArray(d) ? d : d.items ?? d.actions ?? [];
  return items
    .map((a: any) => ({ module: String(a.module ?? ""), action: String(a.action ?? ""), label: String(a.label ?? a.action ?? "") }))
    .filter((a: AccionCatalogo) => a.action);
}

async function fetchExportar(token: string, p: AuditoriaParams, format: FormatoExportacion): Promise<Blob> {
  const res = await fetchConSesion(`${BASE}/export?${aQueryApi(p, { format })}`, {}, token);
  if (await rutaNoExiste(res)) throw new ErrorAuditoria("La exportación llega con el backend de la fase 4.", 404, "SIN_BACKEND");
  if (!res.ok) await lanzarError(res);
  return res.blob();
}

// ───────────────────────── Claves de caché ─────────────────────────

export const clavesAuditoria = {
  todo: ["auditoria"] as const,
  legado: ["auditoria", "legado"] as const,
  eventos: (p: AuditoriaParams) => ["auditoria", "eventos", p] as const,
  evento: (id: string) => ["auditoria", "evento", id] as const,
  entidad: (type: string, id: string) => ["auditoria", "entidad", type, id] as const,
  acciones: ["auditoria", "acciones"] as const,
};

function useToken(): string | undefined {
  const { data } = useSession();
  return data?.user?.accessToken;
}

function useLegado(token?: string): Legado {
  const qc = useQueryClient();
  return useCallback(
    () => qc.fetchQuery({ queryKey: clavesAuditoria.legado, queryFn: () => fetchLegado(token!), staleTime: 30_000 }),
    [qc, token],
  );
}

// ───────────────────────── Hooks de lectura ─────────────────────────

/** Listado paginado por cursor (`nextCursor`). */
export function useEventos(params: AuditoriaParams, habilitado = true) {
  const token = useToken();
  const legado = useLegado(token);
  return useInfiniteQuery({
    queryKey: clavesAuditoria.eventos(params),
    queryFn: ({ pageParam }) => fetchEventos(token!, params, pageParam, legado),
    initialPageParam: null as string | null,
    getNextPageParam: (ultima) => ultima.nextCursor ?? undefined,
    enabled: Boolean(token) && habilitado,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

/** Un evento: primero de lo ya cargado (listados y cronologías), si no `GET /events?id=`. */
export function useEvento(id: string | null) {
  const token = useToken();
  const qc = useQueryClient();
  const legado = useLegado(token);
  const enCache = useCallback((): EventoAuditoria | undefined => {
    if (!id) return undefined;
    for (const [, data] of qc.getQueriesData<{ pages: PaginaEventos[] }>({ queryKey: ["auditoria", "eventos"] })) {
      for (const pagina of data?.pages ?? []) {
        const e = pagina.items.find((x) => x.id === id);
        if (e) return e;
      }
    }
    for (const [, data] of qc.getQueriesData<EventoAuditoria[]>({ queryKey: ["auditoria", "entidad"] })) {
      const e = data?.find((x) => x.id === id);
      if (e) return e;
    }
    return undefined;
  }, [qc, id]);
  return useQuery({
    queryKey: clavesAuditoria.evento(id ?? ""),
    queryFn: () => fetchEvento(token!, id!, enCache, legado),
    enabled: Boolean(token) && Boolean(id),
    placeholderData: enCache,
    staleTime: 5 * 60_000,
  });
}

/** Cronología de una entidad (`GET /entity/:type/:id`). Error `SIN_BACKEND` si la ruta no existe. */
export function useCronologiaEntidad(type: string, id: string | number | null | undefined, habilitado = true) {
  const token = useToken();
  const idTexto = id == null ? "" : String(id);
  return useQuery({
    queryKey: clavesAuditoria.entidad(type, idTexto),
    queryFn: () => fetchCronologia(token!, type, idTexto),
    enabled: Boolean(token) && Boolean(idTexto) && habilitado,
    staleTime: 30_000,
    retry: (n, err) => !(err instanceof ErrorAuditoria && err.status === 404) && n < 2,
  });
}

/** Catálogo `{ module, action, label }` para el filtro Acción. Vacío sin backend nuevo. */
export function useAccionesCatalogo(habilitado = true) {
  const token = useToken();
  return useQuery({
    queryKey: clavesAuditoria.acciones,
    queryFn: () => fetchAcciones(token!),
    enabled: Boolean(token) && habilitado,
    staleTime: 10 * 60_000,
  });
}

// ───────────────────────── Exportar ─────────────────────────

/** Descarga `auditoria_YYYY-MM-DD.xlsx|csv` con los filtros vigentes. */
export function useExportar() {
  const token = useToken();
  return useMutation({
    mutationFn: async ({ params, format }: { params: AuditoriaParams; format: FormatoExportacion }) => {
      const blob = await fetchExportar(token!, params, format);
      const nombre = `auditoria_${formatInTimeZone(new Date(), ZONA, "yyyy-MM-dd")}.${format}`;
      const url = URL.createObjectURL(blob);
      try {
        const a = document.createElement("a");
        a.href = url;
        a.download = nombre;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1_000);
      }
      return nombre;
    },
  });
}

// ───────────────────────── URL ↔ parámetros ─────────────────────────

const RANGOS: RangoFecha[] = ["hoy", "ayer", "7d", "30d", "mes", "mes_anterior", "custom", "todo"];

function leerParams(sp: URLSearchParams): AuditoriaParams {
  const rango = sp.get("rango") as RangoFecha | null;
  const desde = sp.get("desde");
  const hasta = sp.get("hasta");
  const actor = sp.get("actor");
  const entidad = sp.get("entidad");
  const sujeto = sp.get("sujeto");
  const sep = entidad?.indexOf(":") ?? -1;
  return {
    rango: rango && RANGOS.includes(rango) ? rango : desde || hasta ? "custom" : "7d",
    desde: desde && esDia(desde) ? desde : null,
    hasta: hasta && esDia(hasta) ? hasta : null,
    actor: actor && (/^\d+$/.test(actor) || ACTORES_ESPECIALES[actor]) ? actor : null,
    modulos: (sp.get("modulo") ?? "").split(",").map((m) => m.trim()).filter(Boolean),
    accion: sp.get("accion") || null,
    entidad: entidad && sep > 0 ? { type: entidad.slice(0, sep), id: entidad.slice(sep + 1) } : null,
    sujeto: sujeto && /^\d+$/.test(sujeto) ? Number(sujeto) : null,
    q: sp.get("q") ?? "",
    resultado: sp.get("resultado") === "denied" ? "denied" : "all",
    ruido: sp.get("ruido") !== "0",
  };
}

/**
 * Filtros leídos de la URL (`?rango&desde&hasta&actor&modulo&accion&entidad&sujeto&q&resultado&ruido`)
 * y función para cambiarlos con `router.replace` (sin scroll). `id` (evento
 * seleccionado en el panel) se conserva salvo que se pida cambiar.
 */
export function useParamsAuditoria() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const params = useMemo(() => leerParams(new URLSearchParams(sp.toString())), [sp]);

  const escribir = useCallback(
    (cambios: Partial<AuditoriaParams>, extra?: { id?: string | null }) => {
      const s = { ...params, ...cambios };
      const qs = new URLSearchParams();
      if (s.rango !== "7d") qs.set("rango", s.rango);
      if (s.rango === "custom") {
        if (s.desde) qs.set("desde", s.desde);
        if (s.hasta) qs.set("hasta", s.hasta);
      }
      if (s.actor) qs.set("actor", s.actor);
      if (s.modulos.length) qs.set("modulo", s.modulos.join(","));
      if (s.accion) qs.set("accion", s.accion);
      if (s.entidad) qs.set("entidad", `${s.entidad.type}:${s.entidad.id}`);
      if (s.sujeto != null) qs.set("sujeto", String(s.sujeto));
      if (s.q) qs.set("q", s.q);
      if (s.resultado !== "all") qs.set("resultado", s.resultado);
      if (!s.ruido) qs.set("ruido", "0");
      const id = extra && "id" in extra ? extra.id : sp.get("id");
      if (id) qs.set("id", id);
      const cadena = qs.toString();
      router.replace(cadena ? `${pathname}?${cadena}` : pathname, { scroll: false });
    },
    [params, sp, router, pathname],
  );

  const hayFiltros =
    params.rango !== "7d" ||
    Boolean(params.actor) ||
    params.modulos.length > 0 ||
    Boolean(params.accion) ||
    Boolean(params.entidad) ||
    params.sujeto != null ||
    Boolean(params.q) ||
    params.resultado !== "all" ||
    !params.ruido;

  return {
    params,
    setParams: escribir,
    limpiar: () => escribir({ ...PARAMS_POR_DEFECTO }),
    hayFiltros,
    idSeleccionado: sp.get("id") || null,
  };
}
