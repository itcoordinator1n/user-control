/**
 * Formateo de fechas y texto para la pantalla de Usuarios.
 * El backend manda ISO UTC; aquí se muestra en America/Tegucigalpa.
 */
import { format, parseISO, isValid } from "date-fns";
import { es } from "date-fns/locale";
import { formatInTimeZone } from "date-fns-tz";

export const ZONA = "America/Tegucigalpa";

function aFecha(valor: string | Date | null | undefined): Date | null {
  if (!valor) return null;
  const d = valor instanceof Date ? valor : parseISO(valor);
  return isValid(d) ? d : null;
}

/** "hoy 07:52", "ayer 18:10" o "3 dic 2026, 09:15". Vacío → "Nunca". */
export function accesoRelativo(valor: string | null | undefined): string {
  const d = aFecha(valor);
  if (!d) return "Nunca";
  const dia = formatInTimeZone(d, ZONA, "yyyy-MM-dd");
  const hoy = formatInTimeZone(new Date(), ZONA, "yyyy-MM-dd");
  const ayer = formatInTimeZone(new Date(Date.now() - 86_400_000), ZONA, "yyyy-MM-dd");
  const hora = formatInTimeZone(d, ZONA, "HH:mm");
  if (dia === hoy) return `hoy ${hora}`;
  if (dia === ayer) return `ayer ${hora}`;
  return formatInTimeZone(d, ZONA, "d MMM yyyy, HH:mm", { locale: es });
}

/** "marzo 2024" a partir de "2024-03-01". */
export function mesAnio(valor: string | null | undefined): string {
  const d = aFecha(valor);
  return d ? format(d, "MMMM yyyy", { locale: es }) : "";
}

/** "1 de marzo de 2024". */
export function fechaLarga(valor: string | null | undefined): string {
  const d = aFecha(valor);
  return d ? format(d, "d 'de' MMMM 'de' yyyy", { locale: es }) : "—";
}

/** "9821-4470" para 8 dígitos; lo demás tal cual. */
export function telefonoBonito(valor: string | null | undefined): string {
  const t = (valor ?? "").replace(/\D/g, "");
  return t.length === 8 ? `${t.slice(0, 4)}-${t.slice(4)}` : (valor ?? "");
}

/** Hoy en formato `yyyy-MM-dd` (para `max` de inputs de fecha). */
export function hoyISO(): string {
  return formatInTimeZone(new Date(), ZONA, "yyyy-MM-dd");
}

/** Capitaliza un nombre guardado en mayúsculas ("ANA MEJIA" → "Ana Mejia"). */
export function nombrePropio(valor: string | null | undefined): string {
  return (valor ?? "")
    .toLowerCase()
    .replace(/(^|\s|-)(\p{L})/gu, (m) => m.toUpperCase());
}
