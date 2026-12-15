"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import type { VacationDataInterface, EmployeeVacationProfile } from "../_types/dashboard.types";
import { API_URL } from "../_lib/api-url";

interface VacationHookData {
  vacationData: VacationDataInterface[];
  employeeVacationProfiles: { [key: string]: EmployeeVacationProfile };
}

export function useVacationData(enabled: boolean, area: string | null) {
  const { data: session, status: sessionStatus } = useSession();
  const token = session?.user?.accessToken;
  const [data, setData] = useState<VacationHookData | null>(null);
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

    // El backend hoy ignora `area`; se manda igual por si lo empieza a usar.
    const params = new URLSearchParams();
    if (area) params.set("area", area);
    const qs = params.toString() ? `?${params}` : "";

    fetch(`${API_URL}/api/permissions/get-vacation-stats${qs}`, { headers, signal: controller.signal })
      .then((r) => { if (!r.ok) throw new Error(r.statusText); return r.json(); })
      .then((d) => {
        setData({ vacationData: d.stats ?? [], employeeVacationProfiles: d.profiles ?? {} });
        setLoading(false);
      })
      .catch((e) => {
        if (e?.name === "AbortError") return; // petición cancelada: la reemplaza otra
        setError(e.message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [enabled, sessionStatus, token, area]);

  return { data, loading, error };
}
