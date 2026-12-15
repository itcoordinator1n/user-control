"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import type { AttendanceDataInterface } from "../_types/dashboard.types";
import { API_URL } from "../_lib/api-url";

interface AttendanceHookData {
  attendanceData: AttendanceDataInterface[];
  // monthlyData and cardsData removed from initial load:
  //   - cardsData replaced by backend-calculated percentages in attendanceData
  //   - monthlyData fetched on-demand only when exporting to Excel
}

// attendance-history now accepts dateFrom/dateTo (YYYY-MM-DD) and returns
// percentages already calculated for that date range by the backend.
export function useAttendanceData(
  enabled: boolean,
  area: string | null,
  dateFrom?: string,
  dateTo?: string,
) {
  const { data: session, status: sessionStatus } = useSession();
  const token = session?.user?.accessToken;
  const [data, setData] = useState<AttendanceHookData | null>(null);
  // Arranca en true: si no, la vista pinta "0 empleados" antes de tener datos.
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) { setLoading(false); return; }
    if (sessionStatus === "loading") { setLoading(true); return; }
    if (!token) {
      // Sesión resuelta pero sin token: no hay nada que pedir, se avisa.
      setError(sessionStatus === "authenticated" ? "Sesión sin token de acceso" : "No hay sesión activa");
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

    const params = new URLSearchParams();
    if (area) params.set("area", area);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    params.set("lite", "true"); // skip byUser — profiles loaded on-demand
    const qs = `?${params}`;

    fetch(`${API_URL}/api/attendance/attendance-history${qs}`, { headers, signal: controller.signal })
      .then((r) => { if (!r.ok) throw new Error(r.statusText); return r.json(); })
      .then((historyData) => {
        setData({ attendanceData: historyData.attendanceData });
        setLoading(false);
      })
      .catch((e) => {
        if (e?.name === "AbortError") return; // petición cancelada: la reemplaza otra
        setError(e.message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [enabled, sessionStatus, token, area, dateFrom, dateTo]);

  return { data, loading, error };
}
