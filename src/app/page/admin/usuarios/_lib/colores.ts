/**
 * Color de avatar determinista por nombre de área: hash → uno de 6 tonos,
 * cada uno con su par para dark mode. Sustituye a `lib/role-colors.tsx`,
 * que dependía de una lista fija de roles que ya no existe en BD.
 */

const TONOS = [
  "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200",
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200",
  "bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-200",
  "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200",
  "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-200",
] as const;

const SIN_AREA = "bg-muted text-muted-foreground";

function hash(texto: string): number {
  // djb2: estable entre recargas y suficientemente disperso para 6 cubetas
  let h = 5381;
  for (let i = 0; i < texto.length; i++) h = ((h << 5) + h + texto.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Clases Tailwind (fondo + texto, con dark) para el área indicada. */
export function colorPorArea(nombre: string | null | undefined): string {
  const limpio = (nombre ?? "").trim().toLowerCase();
  if (!limpio) return SIN_AREA;
  return TONOS[hash(limpio) % TONOS.length];
}

/** Dos iniciales: primer nombre + primer apellido ("ANA LUCIA MEJIA CRUZ" → "AM"). */
export function iniciales(nombre: string | null | undefined): string {
  const partes = (nombre ?? "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  // Con 3+ palabras asumimos "nombre [segundo nombre] apellido …": tomamos la 1.ª y la penúltima o 3.ª
  const apellido = partes.length >= 3 ? partes[2] : partes[1];
  return (partes[0][0] + apellido[0]).toUpperCase();
}
