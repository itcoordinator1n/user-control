"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { API_URL } from "../_lib/api-url";

export interface DashboardSummaryData {
  activeEmployees: number;
  todayAttendance: {
    present: number;
    total: number;
    percentage: number;
  };
  pendingRequests: {
    permissions: number;
    vacations: number;
    total: number;
  };
}

export function useSummaryData() {
  const { data: session, status: sessionStatus } = useSession();
  const token = session?.user?.accessToken;
  const [data, setData] = useState<DashboardSummaryData | null>(null);
  // Arranca en true: si no, la vista pinta ceros antes de tener datos.
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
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

    fetch(`${API_URL}/api/dashboard/summary`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then((r) => { if (!r.ok) throw new Error(r.statusText); return r.json(); })
      .then((d) => { setData(d); setLoading(false); })
      .catch((e) => {
        if (e?.name === "AbortError") return; // petición cancelada: la reemplaza otra
        setError(e.message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [sessionStatus, token]);

  return { data, loading, error };
}
