"use client"

import { useEffect, useMemo, useState } from "react"
import { useSession } from "next-auth/react"

export interface Feriado {
  /** 'YYYY-MM-DD' */
  date: string
  name: string
  isNational: boolean
  /** 1 = la empresa carga este feriado a vacaciones (sí se descuenta). */
  chargeVacation: 0 | 1
}

/** Respuesta de GET /api/permissions/holidays. */
interface HolidaysPayload {
  holidays: Feriado[]
  /** Si el área del usuario autenticado trabaja sábado. */
  worksSaturday: boolean
}

export interface HolidaysState {
  /** Fechas 'YYYY-MM-DD' de los feriados que NO se descuentan (chargeVacation = 0). */
  feriados: Set<string>
  /** Feriados que la empresa carga a vacaciones (chargeVacation = 1): fecha → nombre. */
  cargadosAVacaciones: Map<string, string>
  /** Nombre por fecha de todos los feriados, para tooltips y la vista previa. */
  nombres: Map<string, string>
  lista: Feriado[]
  /** El área del usuario trabaja sábado: el sábado cuenta como día de vacaciones. */
  trabajaSabado: boolean
  loading: boolean
  error: string | null
}

const VACIO: HolidaysPayload = { holidays: [], worksSaturday: false }

// Varios componentes de la misma pantalla piden el mismo rango (calendario, vista
// previa, tabla, modal). Se comparte la promesa por rango para no repetir la llamada.
const cache = new Map<string, Promise<HolidaysPayload>>()

/** Acepta el objeto nuevo y, por compatibilidad, el array viejo. */
function normalizar(raw: unknown): HolidaysPayload {
  const toFeriado = (f: Partial<Omit<Feriado, "chargeVacation">> & { chargeVacation?: unknown }): Feriado => ({
    date: String(f.date ?? ""),
    name: String(f.name ?? ""),
    isNational: Boolean(f.isNational),
    // El backend puede mandar 1/0 o true/false.
    chargeVacation: f.chargeVacation === true || Number(f.chargeVacation) === 1 ? 1 : 0,
  })
  if (Array.isArray(raw)) {
    return { holidays: raw.map(toFeriado), worksSaturday: false }
  }
  if (raw && typeof raw === "object") {
    const o = raw as { holidays?: unknown; worksSaturday?: unknown }
    return {
      holidays: Array.isArray(o.holidays) ? o.holidays.map(toFeriado) : [],
      worksSaturday: Boolean(o.worksSaturday),
    }
  }
  return VACIO
}

function pedirFeriados(token: string, from?: string, to?: string): Promise<HolidaysPayload> {
  const params = new URLSearchParams()
  if (from) params.set("from", from)
  if (to) params.set("to", to)
  const key = `${from ?? ""}|${to ?? ""}`
  const enCache = cache.get(key)
  if (enCache) return enCache

  const qs = params.toString() ? `?${params}` : ""
  const promesa = fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/permissions/holidays${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
    .then((r) => {
      if (!r.ok) throw new Error("No se pudieron cargar los feriados")
      return r.json() as Promise<unknown>
    })
    .then(normalizar)
    .catch((e) => {
      // Un fallo no debe quedarse cacheado: la siguiente pantalla vuelve a intentar.
      cache.delete(key)
      throw e
    })
  cache.set(key, promesa)
  return promesa
}

/**
 * Feriados generales (aplican a toda la empresa) de GET /api/permissions/holidays,
 * más si el área del usuario trabaja sábado. Sin rango el backend devuelve desde hace
 * 1 año hasta dentro de 1 año. Si falla, `feriados` queda vacío: el conteo sigue
 * siendo lunes a viernes y nunca se bloquea la pantalla.
 */
export function useHolidays(from?: string, to?: string): HolidaysState {
  const { data: session, status } = useSession()
  const token = session?.user?.accessToken
  const [datos, setDatos] = useState<HolidaysPayload>(VACIO)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (status === "loading") return
    if (!token) {
      setLoading(false)
      return
    }
    let cancelado = false
    setLoading(true)
    setError(null)
    pedirFeriados(token, from, to)
      .then((payload) => {
        if (cancelado) return
        setDatos(payload)
        setLoading(false)
      })
      .catch((e: Error) => {
        if (cancelado) return
        setError(e.message)
        setDatos(VACIO)
        setLoading(false)
      })
    return () => {
      cancelado = true
    }
  }, [token, status, from, to])

  const { feriados, cargadosAVacaciones, nombres } = useMemo(() => {
    const feriados = new Set<string>()
    const cargadosAVacaciones = new Map<string, string>()
    const nombres = new Map<string, string>()
    for (const f of datos.holidays) {
      nombres.set(f.date, f.name)
      if (f.chargeVacation === 1) cargadosAVacaciones.set(f.date, f.name)
      else feriados.add(f.date)
    }
    return { feriados, cargadosAVacaciones, nombres }
  }, [datos.holidays])

  return {
    feriados,
    cargadosAVacaciones,
    nombres,
    lista: datos.holidays,
    trabajaSabado: datos.worksSaturday,
    loading,
    error,
  }
}
