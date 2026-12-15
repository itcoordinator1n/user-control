"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import type { VacationMonthlyReport } from "../_types/dashboard.types";
import { API_URL } from "../_lib/api-url";

/**
 * Reporte mensual de vacaciones: quién tomó días en `year`/`month` y cuántos hábiles
 * cayeron dentro del mes. `area` en null trae todas las que el alcance permita.
 */
export function useVacationMonthlyReport(
  enabled: boolean,
  year: number,
  month: number,
  area: string | null,
) {
  const { data: session, status: sessionStatus } = useSession();
  const token = session?.user?.accessToken;
  const [data, setData] = useState<VacationMonthlyReport | null>(null);
  // Arranca en true: si no, la sección pinta "nadie tomó vacaciones" antes de tener datos.
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) { setLoading(false); return; }
    if (sessionStatus === "loading") { setLoading(true); return; }
    if (!token) {
      setError(sessionStatus === "authenticated" ? "Sesión sin token de acceso" : "No hay sesión activa");
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

    const params = new URLSearchParams({ year: String(year), month: String(month) });
    if (area) params.set("area", area);

    fetch(`${API_URL}/api/permissions/vacation-monthly-report?${params}`, { headers, signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) {
          // El backend manda `{ error }` en los 400/500; se prefiere ese texto al statusText.
          const body = await r.json().catch(() => null);
          throw new Error(body?.error || r.statusText || `Error ${r.status}`);
        }
        return r.json();
      })
      .then((d: VacationMonthlyReport) => {
        setData({
          year: Number(d.year),
          month: Number(d.month),
          totalDays: Number(d.totalDays) || 0,
          totalEmployees: Number(d.totalEmployees) || 0,
          byArea: d.byArea ?? [],
          employees: d.employees ?? [],
        });
        setLoading(false);
      })
      .catch((e) => {
        if (e?.name === "AbortError") return; // petición cancelada: la reemplaza otra
        setError(e.message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [enabled, sessionStatus, token, year, month, area]);

  return { data, loading, error };
}
