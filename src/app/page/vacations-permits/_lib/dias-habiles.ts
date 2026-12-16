/**
 * Conteo de días hábiles en el portal del empleado. Fuente única del número que ven
 * el empleado (calendario y vista previa), el jefe (modal de detalle) y la tabla.
 * Es el espejo de DIAS_HABILES_GOZADOS del backend:
 *
 *   naturales − domingos − (sábados, salvo que el área trabaje sábado)
 *             − feriados NO cargados a vacaciones que caigan en un día que cuenta.
 *
 * `feriados` debe traer solo los feriados con chargeVacation = 0 (ver useHolidays);
 * los cargados a vacaciones se descuentan como cualquier día normal.
 *
 * Las fechas se parsean SIEMPRE por componentes: `new Date('YYYY-MM-DD')` se
 * interpreta en UTC y en Honduras (UTC-6) corre el día un lugar.
 */

/** Date local a medianoche desde 'YYYY-MM-DD[THH:mm]', 'DD/MM/YYYY' o un Date. */
export function parsearFechaLocal(valor: string | Date | null | undefined): Date {
  if (!valor) return new Date(NaN)
  if (valor instanceof Date) {
    return new Date(valor.getFullYear(), valor.getMonth(), valor.getDate())
  }
  const s = String(valor).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const [y, m, d] = s.split("T")[0].split(" ")[0].split("-").map(Number)
    return new Date(y, m - 1, d)
  }
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
    const [d, m, y] = s.split("/").map(Number)
    return new Date(y, m - 1, d)
  }
  return new Date(NaN)
}

/** 'YYYY-MM-DD' en local, sin pasar por toISOString (que usa UTC). */
export function aISO(fecha: Date): string {
  const y = fecha.getFullYear()
  const m = String(fecha.getMonth() + 1).padStart(2, "0")
  const d = String(fecha.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function esFinDeSemana(fecha: Date): boolean {
  const dow = fecha.getDay()
  return dow === 0 || dow === 6
}

/**
 * ¿Ese día cuenta como día de vacaciones (antes de mirar feriados)?
 * Lunes a viernes siempre; sábado solo si el área trabaja sábado; domingo nunca.
 */
export function esDiaQueCuenta(fecha: Date, trabajaSabado = false): boolean {
  const dow = fecha.getDay()
  if (dow === 0) return false
  if (dow === 6) return trabajaSabado
  return true
}

/** Días naturales entre dos fechas, inclusive. 0 si alguna no es válida. */
export function contarDiasTotales(inicio: string | Date, fin: string | Date): number {
  const a = parsearFechaLocal(inicio)
  const b = parsearFechaLocal(fin)
  if (isNaN(a.getTime()) || isNaN(b.getTime()) || b < a) return 0
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1
}

/**
 * Días que se descuentan de vacaciones entre dos fechas, inclusive.
 * `feriados` es un Set de 'YYYY-MM-DD' con los feriados NO cargados a vacaciones.
 * 0 si alguna fecha no es válida; nunca negativo.
 */
export function contarDiasHabiles(
  inicio: string | Date,
  fin: string | Date,
  feriados: Set<string> = new Set(),
  trabajaSabado = false,
): number {
  const a = parsearFechaLocal(inicio)
  const b = parsearFechaLocal(fin)
  if (isNaN(a.getTime()) || isNaN(b.getTime()) || b < a) return 0
  let count = 0
  const cur = new Date(a)
  while (cur <= b) {
    if (esDiaQueCuenta(cur, trabajaSabado) && !feriados.has(aISO(cur))) count++
    cur.setDate(cur.getDate() + 1)
  }
  return Math.max(0, count)
}

/**
 * Feriados de `feriados` que caen en un día que cuenta dentro del rango: los que de
 * verdad se dejaron de descontar. Devuelve las claves 'YYYY-MM-DD' ordenadas.
 */
export function feriadosEnRango(
  inicio: string | Date,
  fin: string | Date,
  feriados: Set<string>,
  trabajaSabado = false,
): string[] {
  const a = parsearFechaLocal(inicio)
  const b = parsearFechaLocal(fin)
  if (isNaN(a.getTime()) || isNaN(b.getTime()) || b < a) return []
  const out: string[] = []
  const cur = new Date(a)
  while (cur <= b) {
    const iso = aISO(cur)
    if (esDiaQueCuenta(cur, trabajaSabado) && feriados.has(iso)) out.push(iso)
    cur.setDate(cur.getDate() + 1)
  }
  return out
}

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

/** '2026-12-25' → '25 dic'. */
export function formatoDiaMes(iso: string): string {
  const d = parsearFechaLocal(iso)
  if (isNaN(d.getTime())) return iso
  return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]}`
}
