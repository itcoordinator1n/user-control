"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { API_URL } from "../_lib/api-url";

export function usePermissionsData(
  enabled: boolean,
  area?: string | null,
  dateFrom?: string,
  dateTo?: string
) {
  const { data: session, status: sessionStatus } = useSession();
  const token = session?.user?.accessToken;
  const [data, setData] = useState<any>(null);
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

    const params = new URLSearchParams();
    if (area && area !== "Todas") params.set("area", area);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    const qs = `?${params.toString()}`;

    fetch(
      `${API_URL}/api/statistics/get-permissions-personal-statistics${qs}`,
      { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal }
    )
      .then((r) => { if (!r.ok) throw new Error(r.statusText); return r.json(); })
      .then((d) => { setData(d); setLoading(false); })
      .catch((e) => {
        if (e?.name === "AbortError") return; // petición cancelada: la reemplaza otra
        setError(e.message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [enabled, sessionStatus, token, area, dateFrom, dateTo]);

  return { data, loading, error };
}
