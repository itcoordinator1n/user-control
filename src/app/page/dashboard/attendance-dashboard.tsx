"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { exportarAsistenciaCompleta, periodoAFechas } from "./_lib/exportar-asistencia";
import { useDashboardPermissions } from "./_hooks/use-dashboard-permissions";
import { useSummaryData } from "./_hooks/use-summary";
import { AreaFilter } from "./_components/shared/area-filter";
import { PeriodFilter } from "./_components/shared/period-filter";
import type { DashboardView } from "./_types/dashboard.types";

import {
  Download,
  Loader2,
  TrendingDown,
  TrendingUp,
  Plane,
  FileText,
  UserCheck,
  Settings,
  AlertCircle,
  ShieldOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

// ─── Rutas de cada subvista ───────────────────────────────────────────────────
// Antes las subvistas vivían en un `useState` y la URL no cambiaba: "atrás" sacaba del
// módulo entero y F5 volvía siempre al resumen. Ahora cada una es una ruta real bajo
// /page/dashboard/<slug>; el middleware ya cubre `/page/dashboard(?:\/.*)?`.
export const DASHBOARD_ROUTES: Record<DashboardView, string> = {
  attendance:  "/page/dashboard/attendance",
  vacations:   "/page/dashboard/vacations",
  permissions: "/page/dashboard/permissions",
  "hr-admin":  "/page/dashboard/hr-admin",
};

/**
 * Lo que ve quien entra por URL a una subvista que su rol no tiene. No redirige: si
 * lo hiciera y el resumen tampoco tuviera nada, se quedaría rebotando entre las dos.
 */
export function DashboardNoAccess() {
  return (
    <div className="min-h-screen bg-background p-6 flex items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-center">
        <ShieldOff className="h-12 w-12 text-gray-400" />
        <h2 className="text-xl font-semibold text-gray-800">Sin acceso a esta sección</h2>
        <p className="max-w-sm text-sm text-gray-500">
          Tu rol no tiene habilitada esta parte del panel.
        </p>
        <Button asChild variant="outline" size="sm">
          <Link href="/page/dashboard">Volver al resumen</Link>
        </Button>
      </div>
    </div>
  );
}

// ─── Orchestrator ─────────────────────────────────────────────────────────────
export default function AttendanceDashboard() {
  const router = useRouter();
  const { canView, isAreaRestricted, userArea } = useDashboardPermissions();

  return (
    <DashboardSummary
      canView={canView}
      isAreaRestricted={isAreaRestricted}
      userArea={userArea}
      onNavigate={(view) => router.push(DASHBOARD_ROUTES[view])}
    />
  );
}

// ─── Summary component ────────────────────────────────────────────────────────
interface SummaryProps {
  canView: (view: DashboardView) => boolean;
  isAreaRestricted: boolean;
  userArea: string | null;
  onNavigate: (view: DashboardView) => void;
}

const VISTAS: DashboardView[] = ["attendance", "vacations", "permissions", "hr-admin"];

function DashboardSummary({ canView, isAreaRestricted, userArea, onNavigate }: SummaryProps) {
  const { data: session, status: sessionStatus } = useSession();
  const { data: summary, loading, error } = useSummaryData();
  const [selectedArea, setSelectedArea] = useState(userArea ?? "Planta");
  const [selectedPeriod, setSelectedPeriod] = useState("Este Mes");
  const [exportando, setExportando] = useState(false);
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  // Si la sesión ya está resuelta y ninguna vista aplica, el rol no tiene nada aquí.
  const sinSecciones = sessionStatus !== "loading" && !VISTAS.some(canView);

  // Este botón no tenía onClick: se veía habilitado y no descargaba nada. Usa la misma
  // exportación que la vista de Asistencia, con el área y el período de esta pantalla.
  const exportar = async () => {
    const token = session?.user?.accessToken;
    if (!token) return;
    setExportando(true);
    setExportMsg(null);
    try {
      const { dateFrom, dateTo } = periodoAFechas(selectedPeriod);
      const filas = await exportarAsistenciaCompleta({
        token,
        area: isAreaRestricted ? (userArea ?? selectedArea) : selectedArea,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      if (filas === 0) setExportMsg("No hay registros para el área y período seleccionados.");
    } catch (err) {
      console.error("Error al exportar:", err);
      setExportMsg(err instanceof Error ? err.message : "No se pudo generar el archivo.");
    } finally {
      setExportando(false);
    }
  };

  return (
    <div className="min-h-screen bg-background transition-colors duration-300 p-6">
      <div className="max-w-7xl mx-auto">

        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Panel de Estadísticas y Asistencia
            </h1>
            <p className="text-gray-600 mt-1">
              {loading
                ? "Cargando datos..."
                : summary
                  ? `${summary.activeEmployees} empleados activos`
                  : "Monitorea la asistencia y métricas de rendimiento de empleados"}
            </p>
          </div>

          {/* Área y período solo afectan al Excel, no a las tarjetas: por eso van pegados
              al botón y con su rótulo. Antes estaban en una fila de "filtros" junto a un
              buscador que no filtraba nada. */}
          {!sinSecciones && (
            <div className="flex flex-col items-end gap-1">
              <span className="text-xs font-medium uppercase tracking-wide text-gray-500">
                Filtros de exportación
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <AreaFilter
                  value={isAreaRestricted ? (userArea ?? selectedArea) : selectedArea}
                  onChange={isAreaRestricted ? () => {} : setSelectedArea}
                  disabled={isAreaRestricted}
                  includeAll={false}
                />
                <PeriodFilter value={selectedPeriod} onChange={setSelectedPeriod} variant="attendance" />
                <Button onClick={exportar} disabled={exportando} className="flex items-center gap-2">
                  {exportando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  Exportar a Excel
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* El resumen fallaba en silencio: las tarjetas quedaban en "—" sin explicar por qué. */}
        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span className="flex-1">No se pudo cargar el resumen: {error}</span>
          </div>
        )}

        {exportMsg && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <span className="flex-1">{exportMsg}</span>
            <button type="button" onClick={() => setExportMsg(null)} className="text-amber-600 hover:text-amber-900 font-medium">
              Cerrar
            </button>
          </div>
        )}

        {/* Rol sin ninguna vista: antes la pantalla quedaba en blanco bajo el título. */}
        {sinSecciones && (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-16 text-center">
            <ShieldOff className="h-10 w-10 text-gray-400" />
            <p className="text-lg font-medium text-gray-800">
              Tu rol no tiene secciones habilitadas en este panel
            </p>
            <p className="max-w-md text-sm text-gray-500">
              Si creés que deberías ver asistencia, vacaciones o permisos, revisá tus permisos
              en tu perfil o pedíselo a RR.HH.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link href="/page/profile">Ir a mi perfil</Link>
            </Button>
          </div>
        )}

        {/* Stats Cards — visible only for allowed views */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

          {canView("attendance") && (
            <Card
              className="cursor-pointer hover:shadow-lg transition-all duration-200 hover:scale-105 border-2 hover:border-blue-300"
              onClick={() => onNavigate("attendance")}
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">Asistencia Hoy</CardTitle>
                <UserCheck className="h-4 w-4 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {summary
                    ? `${summary.todayAttendance.present}/${summary.todayAttendance.total}`
                    : "—"}
                </div>
                <div className="flex items-center text-sm">
                  <span className="text-gray-600 mr-2">
                    {summary ? `${summary.todayAttendance.percentage}%` : "—"}
                  </span>
                  <Badge variant="default" className="text-xs bg-green-100 text-green-800">
                    <TrendingUp className="h-3 w-3 mr-1" />
                    Ver detalle
                  </Badge>
                </div>
              </CardContent>
            </Card>
          )}

          {canView("vacations") && (
            <Card
              className="cursor-pointer hover:shadow-lg transition-all duration-200 hover:scale-105 border-2 hover:border-blue-300"
              onClick={() => onNavigate("vacations")}
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">Vacaciones Pendientes</CardTitle>
                <Plane className="h-4 w-4 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {summary ? summary.pendingRequests.vacations : "—"}
                </div>
                <div className="flex items-center text-sm">
                  <span className="text-gray-600 mr-2">solicitudes</span>
                  <Badge variant="default" className="text-xs bg-yellow-100 text-yellow-800">
                    <TrendingUp className="h-3 w-3 mr-1" />
                    Ver detalle
                  </Badge>
                </div>
              </CardContent>
            </Card>
          )}

          {canView("permissions") && (
            <Card
              className="cursor-pointer hover:shadow-lg transition-all duration-200 hover:scale-105 border-2 hover:border-blue-300"
              onClick={() => onNavigate("permissions")}
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">Permisos Pendientes</CardTitle>
                <FileText className="h-4 w-4 text-purple-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {summary ? summary.pendingRequests.permissions : "—"}
                </div>
                <div className="flex items-center text-sm">
                  <span className="text-gray-600 mr-2">solicitudes</span>
                  <Badge variant="default" className="text-xs bg-purple-100 text-purple-800">
                    <TrendingDown className="h-3 w-3 mr-1" />
                    Ver detalle
                  </Badge>
                </div>
              </CardContent>
            </Card>
          )}

          {canView("hr-admin") && (
            <Card
              className="cursor-pointer hover:shadow-lg transition-all duration-200 hover:scale-105 border-2 hover:border-gray-300"
              onClick={() => onNavigate("hr-admin")}
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">Administración RR.HH.</CardTitle>
                <Settings className="h-4 w-4 text-gray-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">Config</div>
                <div className="flex items-center text-sm">
                  <span className="text-gray-600 mr-2">Horarios · Festivos · Excepciones</span>
                  <Badge variant="default" className="text-xs bg-gray-100 text-gray-800">
                    <TrendingUp className="h-3 w-3 mr-1" />
                    Administrar
                  </Badge>
                </div>
              </CardContent>
            </Card>
          )}

        </div>
      </div>
    </div>
  );
}
