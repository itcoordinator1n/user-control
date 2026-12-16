/**
 * Formateo de la pantalla de Auditoría: fechas (el backend manda ISO UTC y aquí
 * se muestra en America/Tegucigalpa), etiquetas de módulos, resultados, actores
 * y nombres amigables de los campos de `changes`.
 */
import { parseISO, isValid } from "date-fns";
import { es } from "date-fns/locale";
import { formatInTimeZone } from "date-fns-tz";
import type { StatusTone } from "@/components/system";
import type { ActorEvento, EventoAuditoria, ResultadoEvento } from "./auditoria.api";

export { ZONA, nombrePropio } from "../../usuarios/_lib/formato";
import { ZONA } from "../../usuarios/_lib/formato";

function aFecha(valor: string | Date | null | undefined): Date | null {
  if (!valor) return null;
  const d = valor instanceof Date ? valor : parseISO(valor);
  return isValid(d) ? d : null;
}

// ───────────────────────── Fechas ─────────────────────────

/** "16/12 14:05:33" (tabla de escritorio). */
export function fechaHoraCorta(ts: string | null | undefined): string {
  const d = aFecha(ts);
  return d ? formatInTimeZone(d, ZONA, "dd/MM HH:mm:ss") : "—";
}

/** "14:05" (segunda línea en móvil). */
export function horaCorta(ts: string | null | undefined): string {
  const d = aFecha(ts);
  return d ? formatInTimeZone(d, ZONA, "HH:mm") : "—";
}

/** "martes, 16 de diciembre de 2026, 14:05:33" en Tegucigalpa. */
export function fechaCompleta(ts: string | null | undefined): string {
  const d = aFecha(ts);
  return d ? formatInTimeZone(d, ZONA, "EEEE, d 'de' MMMM 'de' yyyy, HH:mm:ss", { locale: es }) : "—";
}

/** "2026-12-16 20:05:33 UTC" (tooltip y detalle). */
export function fechaUTC(ts: string | null | undefined): string {
  const d = aFecha(ts);
  return d ? formatInTimeZone(d, "UTC", "yyyy-MM-dd HH:mm:ss 'UTC'") : "—";
}

/** "hoy 14:05", "ayer 09:10" o "3 dic 2026, 09:15" (cronologías compactas). */
export function fechaRelativa(ts: string | null | undefined): string {
  const d = aFecha(ts);
  if (!d) return "—";
  const clave = claveDia(ts);
  const hoy = claveDia(new Date().toISOString());
  const ayer = claveDia(new Date(Date.now() - 86_400_000).toISOString());
  const hora = formatInTimeZone(d, ZONA, "HH:mm");
  if (clave === hoy) return `hoy ${hora}`;
  if (clave === ayer) return `ayer ${hora}`;
  return formatInTimeZone(d, ZONA, "d MMM yyyy, HH:mm", { locale: es });
}

/** Día civil en Tegucigalpa (`yyyy-MM-dd`) para agrupar la cronología. */
export function claveDia(ts: string | null | undefined): string {
  const d = aFecha(ts);
  return d ? formatInTimeZone(d, ZONA, "yyyy-MM-dd") : "";
}

/** Cabecera de grupo: "Hoy, 16 de diciembre" · "Ayer, 15 de diciembre" · "12 dic" · "12 dic 2025". */
export function etiquetaDia(clave: string): string {
  if (!clave) return "Sin fecha";
  const hoy = claveDia(new Date().toISOString());
  const ayer = claveDia(new Date(Date.now() - 86_400_000).toISOString());
  // La clave ya es un día civil de Tegucigalpa: se formatea como UTC para no desplazarlo
  const d = parseISO(`${clave}T12:00:00Z`);
  if (!isValid(d)) return clave;
  if (clave === hoy) return `Hoy, ${formatInTimeZone(d, "UTC", "d 'de' MMMM", { locale: es })}`;
  if (clave === ayer) return `Ayer, ${formatInTimeZone(d, "UTC", "d 'de' MMMM", { locale: es })}`;
  const mismoAnio = clave.slice(0, 4) === hoy.slice(0, 4);
  return formatInTimeZone(d, "UTC", mismoAnio ? "d MMM" : "d MMM yyyy", { locale: es });
}

// ───────────────────────── Módulos ─────────────────────────

export interface ModuloInfo {
  value: string;
  label: string;
}

/** Catálogo de módulos del contrato §4 (orden de los chips de filtro). */
export const MODULOS: ModuloInfo[] = [
  { value: "auth", label: "Autenticación" },
  { value: "users", label: "Usuarios" },
  { value: "roles", label: "Roles" },
  { value: "requests", label: "Solicitudes" },
  { value: "vacations", label: "Vacaciones" },
  { value: "hr_admin", label: "RRHH config" },
  { value: "production", label: "Producción" },
  { value: "equipos", label: "Equipos" },
  { value: "export", label: "Exportaciones" },
  { value: "attendance", label: "Asistencia" },
  { value: "access", label: "Accesos" },
];

export function etiquetaModulo(modulo: string | null | undefined): string {
  if (!modulo) return "—";
  return MODULOS.find((m) => m.value === modulo)?.label ?? humanizar(modulo);
}

// ───────────────────────── Resultado ─────────────────────────

export function estadoResultado(r: ResultadoEvento | string | null | undefined): { tone: StatusTone; label: string; punto: string } {
  switch (r) {
    case "denied": return { tone: "bad", label: "Denegado", punto: "bg-red-500" };
    case "error": return { tone: "bad", label: "Error", punto: "bg-red-500" };
    case "validation": return { tone: "warn", label: "Validación", punto: "bg-amber-500" };
    default: return { tone: "ok", label: "Correcto", punto: "bg-primary" };
  }
}

// ───────────────────────── Actor ─────────────────────────

export function nombreActor(actor: ActorEvento | null | undefined): string {
  if (!actor) return "—";
  switch (actor.type) {
    case "system": return actor.name || "Sistema";
    case "api_key": return actor.name ? `API · ${actor.name}` : "API";
    case "anonymous": return "Anónimo";
    default: return actor.name || (actor.id != null ? `Usuario #${actor.id}` : "Usuario");
  }
}

export function etiquetaTipoActor(type: ActorEvento["type"]): string {
  switch (type) {
    case "system": return "Sistema";
    case "api_key": return "API";
    case "anonymous": return "Anónimo";
    default: return "Usuario";
  }
}

export function etiquetaPlataforma(p: string | null | undefined): string {
  if (!p) return "—";
  const mapa: Record<string, string> = { admin: "Administración", rrhh: "RR. HH.", produccion: "Producción", equipos: "Equipos", mercadeo: "Mercadeo" };
  return mapa[p] ?? humanizar(p);
}

/** Primera línea de una fila: `summary` o `actionLabel + entity.label`. */
export function tituloEvento(e: EventoAuditoria): string {
  if (e.summary) return e.summary;
  return [e.actionLabel, e.entity.label].filter(Boolean).join(" · ") || e.action;
}

/** Nombre corto del navegador a partir del user agent. */
export function navegadorCorto(ua: string | null | undefined): string {
  if (!ua) return "—";
  const u = ua.toLowerCase();
  const nav =
    u.includes("edg/") ? "Edge"
    : u.includes("opr/") || u.includes("opera") ? "Opera"
    : u.includes("chrome/") && !u.includes("chromium") ? "Chrome"
    : u.includes("firefox/") ? "Firefox"
    : u.includes("safari/") ? "Safari"
    : u.includes("postman") ? "Postman"
    : u.includes("curl/") ? "curl"
    : "Navegador";
  const so =
    u.includes("android") ? "Android"
    : u.includes("iphone") || u.includes("ipad") ? "iOS"
    : u.includes("windows") ? "Windows"
    : u.includes("mac os") ? "macOS"
    : u.includes("linux") ? "Linux"
    : "";
  return so ? `${nav} · ${so}` : nav;
}

// ───────────────────────── Cambios ─────────────────────────

const CAMPOS: Record<string, string> = {
  bln_activo: "Activo",
  active: "Activo",
  status: "Activo",
  int_dias_vacaciones: "Ajuste de vacaciones",
  int_fk_estado: "Estado",
  roles: "Roles",
  roleIds: "Roles",
  permissionIds: "Permisos",
  permissions: "Permisos",
  userIds: "Usuarios",
  users: "Usuarios",
  name: "Nombre",
  username: "Usuario",
  email: "Correo",
  phone: "Teléfono",
  position: "Puesto",
  area: "Área",
  areaId: "Área",
  boss: "Jefe inmediato",
  bossId: "Jefe inmediato",
  hireDate: "Fecha de contrato",
  userType: "Tipo de usuario",
  userTypeId: "Tipo de usuario",
  contractType: "Contratación",
  contractTypeId: "Contratación",
  marksAttendance: "Control de asistencia",
  passwordPending: "Clave pendiente",
  description: "Descripción",
  platformId: "Plataforma",
  platform: "Plataforma",
};

/** Nombre amigable de un campo de `changes`; si no está en el mapa, se humaniza. */
export function nombreCampo(campo: string): string {
  return CAMPOS[campo] ?? humanizar(campo.replace(/^(bln|int|txt|dte|fk)_/g, "").replace(/_fk_/g, "_"));
}

/** Campos cuyo valor es una lista: se muestran como +/− en vez de antes/después. */
export const CAMPOS_LISTA = new Set(["roles", "roleIds", "permissionIds", "permissions", "userIds", "users"]);

/** Texto plano de un valor de `changes`. */
export function valorMostrable(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") return /^\d{4}-\d{2}-\d{2}T/.test(v) ? fechaRelativa(v) : v;
  if (Array.isArray(v)) return v.map(valorMostrable).join(", ") || "—";
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o.name === "string") return o.name;
    if (typeof o.label === "string") return o.label;
    return JSON.stringify(v);
  }
  return String(v);
}

/** Elementos de una lista como claves comparables (ids o nombres). */
export function elementosLista(v: unknown): string[] {
  if (!Array.isArray(v)) return v == null ? [] : [valorMostrable(v)];
  return v.map(valorMostrable);
}

/** "snake_case" / "camelCase" → "Snake case". */
export function humanizar(texto: string): string {
  const con = texto
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_\-.]+/g, " ")
    .trim()
    .toLowerCase();
  return con ? con[0].toUpperCase() + con.slice(1) : texto;
}
