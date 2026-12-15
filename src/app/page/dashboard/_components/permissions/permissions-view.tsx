"use client"

import { useState, useMemo } from "react"
import { usePermissionsData } from "../../_hooks/use-permissions"
import { AreaFilter } from "../shared/area-filter"
import { PeriodFilter } from "../shared/period-filter"
import { DashboardSkeleton } from "../shared/dashboard-skeleton"
import { normalizeStatus } from "../../_lib/status"
import type { PermissionRequestsType, PermissionsDataType } from "../../_types/dashboard.types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import {
  ArrowLeft,
  Filter,
  ChevronUp,
  ChevronDown,
  BarChart3,
  Download,
  Building2,
  Calendar,
  Search,
  Users,
  Clock,
  AlertCircle,
  TrendingUp,
  CheckCircle,
  XCircle,
  FileText,
  CalendarDays,
  UserCheck,
  Timer,
  Shield,
} from "lucide-react"


// Empleado tal como lo manda el backend, más el área a la que pertenece.
type Employee = PermissionsDataType["employees"][number] & { area: string }

type PermissionsDashboardProps = {
  showPermissionDetail: boolean
  setShowPermissionDetail: (boolean: boolean) => void
}

function periodToDates(period: string): { dateFrom: string; dateTo: string } {
  const today = new Date();
  // Fecha local, no UTC: con toISOString() de noche se iba al día siguiente.
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  switch (period) {
    case "Hoy": { const s = fmt(today); return { dateFrom: s, dateTo: s }; }
    case "Esta Semana": {
      const day = today.getDay();
      const start = new Date(today);
      start.setDate(today.getDate() + (day === 0 ? -6 : 1 - day));
      return { dateFrom: fmt(start), dateTo: fmt(today) };
    }
    case "Este Mes": return { dateFrom: fmt(new Date(today.getFullYear(), today.getMonth(), 1)), dateTo: fmt(today) };
    case "Último Trimestre": {
      const start = new Date(today);
      start.setMonth(today.getMonth() - 3);
      return { dateFrom: fmt(start), dateTo: fmt(today) };
    }
    case "Este Año": return { dateFrom: fmt(new Date(today.getFullYear(), 0, 1)), dateTo: fmt(today) };
    default: return { dateFrom: "", dateTo: "" };
  }
}

function formatDateTime(isoString: string) {
  if (!isoString) return { date: "-", time: "-" };
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return { date: isoString, time: "" }; // fallback
  
  const day = d.getDate().toString().padStart(2, '0');
  const monthNames = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const month = monthNames[d.getMonth()];
  const year = d.getFullYear();
  const dateStr = `${day} ${month} ${year}`;
  
  let hours = d.getHours();
  const minutes = d.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12; 
  const timeStr = `${hours}:${minutes} ${ampm}`;
  
  return { date: dateStr, time: timeStr };
}

// Nombre completo del supervisor, o nombre + primer apellido si no cabe en la tarjeta.
function shortSupervisorName(fullName: string) {
  const name = (fullName ?? "").trim();
  if (name.length <= 24) return name;
  return name.split(/\s+/).slice(0, 2).join(" ");
}

export default function PermissionsDashboard({ showPermissionDetail, setShowPermissionDetail }: PermissionsDashboardProps) {
  const [showFilters, setShowFilters] = useState(false)
  const [showAreaCards, setShowAreaCards] = useState(true)
  const [selectedArea, setSelectedArea] = useState("Todas")
  // Supervisor elegido en las tarjetas; null = todos. Las tarjetas son por jefe, no por área.
  const [selectedSupervisorId, setSelectedSupervisorId] = useState<number | null>(null)
  const [selectedPeriod, setSelectedPeriod] = useState("Este Mes")
  const [searchTerm, setSearchTerm] = useState("")
  const [currentEmployeePage, setCurrentEmployeePage] = useState(1)
  const [employeesPerPage, setEmployeesPerPage] = useState(10)

  // Employee detail modal states
  const [showEmployeeModal, setShowEmployeeModal] = useState(false)
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null)
  const [permissionRecordsFilter, setPermissionRecordsFilter] = useState("all")
  const [permissionRecordsPerPage, setPermissionRecordsPerPage] = useState(10)
  const [currentPermissionPage, setCurrentPermissionPage] = useState(1)

  const [customDateFrom, setCustomDateFrom] = useState("")
  const [customDateTo, setCustomDateTo] = useState("")
  const isCustomRange = selectedPeriod === "Rango Personalizado"

  const { dateFrom: computedFrom, dateTo: computedTo } = useMemo(() => {
    if (isCustomRange) {
      if (customDateFrom && customDateTo) return { dateFrom: customDateFrom, dateTo: customDateTo };
      return { dateFrom: "", dateTo: "" };
    }
    return periodToDates(selectedPeriod);
  }, [selectedPeriod, isCustomRange, customDateFrom, customDateTo]);

  const apiArea = selectedArea === "Todas" ? null : selectedArea;
  const { data: statistics, loading, error: fetchError } = usePermissionsData(true, apiArea, computedFrom, computedTo);
  const permissionRequests = statistics?.permissionRequests as PermissionRequestsType[] | undefined;
  const permissionsData = statistics?.permissionsData as PermissionsDataType[] | undefined;
  const error = fetchError ?? "";

  const availableAreas = useMemo(() => {
    if (!permissionsData) return [];
    return Array.from(new Set(permissionsData.map((a) => a.area)));
  }, [permissionsData]);

  // Único punto de filtrado para el detalle: área del dropdown + supervisor de la tarjeta.
  const visibleAreas = useMemo(() => {
    if (!permissionsData) return [];
    return permissionsData.filter(
      (area) =>
        (selectedArea === "Todas" || area.area === selectedArea) &&
        (selectedSupervisorId === null || area.supervisorId === selectedSupervisorId),
    );
  }, [permissionsData, selectedArea, selectedSupervisorId]);

  const selectedSupervisor = useMemo(
    () => (selectedSupervisorId === null ? null : permissionsData?.find((a) => a.supervisorId === selectedSupervisorId) ?? null),
    [permissionsData, selectedSupervisorId],
  );

  const visibleEmployeesCount = visibleAreas.reduce((acc, area) => acc + area.employees.length, 0);
  const totalEmployeePages = Math.ceil(visibleEmployeesCount / employeesPerPage);

  // Al cambiar el área del dropdown, el supervisor elegido se suelta si ya no queda entre las tarjetas.
  const handleAreaChange = (value: string) => {
    setSelectedArea(value);
    setCurrentEmployeePage(1);
    if (selectedSupervisorId !== null) {
      const stillVisible = permissionsData?.some(
        (area) => area.supervisorId === selectedSupervisorId && (value === "Todas" || area.area === value),
      );
      if (!stillVisible) setSelectedSupervisorId(null);
    }
  };

  const handleEmployeeClick = (employeeName: string) => {
    const employee = permissionsData?.flatMap((area) => area.employees.map((emp): Employee => ({ ...emp, area: area.area })))
    .find((emp) => emp.name === employeeName)
    if (employee) {
      setSelectedEmployee(employee)
      setShowEmployeeModal(true)
      setCurrentPermissionPage(1)
    }
  }

  const getRiskLevelColor = (level: any) => {
    switch (level) {
      case "green":
        return "text-green-600 bg-green-50"
      case "yellow":
        return "text-yellow-600 bg-yellow-50"
      case "red":
        return "text-red-600 bg-red-50"
      default:
        return "text-gray-600 bg-gray-50"
    }
  }

  const getRiskLevelText = (level: any) => {
    switch (level) {
      case "green":
        return "Bajo"
      case "yellow":
        return "Medio"
      case "red":
        return "Alto"
      default:
        return "Normal"
    }
  }

  // El estado llega en español ("Aprobada") o inglés según el origen; se normaliza antes de comparar.
  const getStatusIcon = (status: string) => {
    switch (normalizeStatus(status)) {
      case "approved":
        return <CheckCircle className="h-4 w-4 text-green-600" />
      case "rejected":
        return <XCircle className="h-4 w-4 text-red-600" />
      default:
        return <Clock className="h-4 w-4 text-yellow-600" />
    }
  }

  const getStatusColor = (status: string) => {
    switch (normalizeStatus(status)) {
      case "approved":
        return "text-green-600"
      case "rejected":
        return "text-red-600"
      default:
        return "text-yellow-600"
    }
  }

// La exportación respeta los mismos filtros que la pantalla (área del dropdown y
// supervisor de la tarjeta): exportar todo mientras se mira un equipo confundía.
const exportToExcel = async () => {
  if (visibleAreas.length === 0) return;

  const slug = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const sufijo = selectedSupervisor
    ? `_${slug(selectedSupervisor.supervisor)}`
    : selectedArea !== "Todas" ? `_${slug(selectedArea)}` : "";
  const fileName = `reporte_permisos${sufijo}.xlsx`;

  // Las solicitudes no cuelgan de las tarjetas: se filtran por los mismos criterios.
  const visibleRequests = (permissionRequests ?? []).filter(
    (req) =>
      (selectedArea === "Todas" || req.area === selectedArea) &&
      (selectedSupervisorId === null || req.supervisorId === selectedSupervisorId),
  );

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Mi App";

  // 1️⃣ Hoja de Resumen por Área
  const summarySheet = workbook.addWorksheet("Resumen por Área");
  summarySheet.columns = [
    { header: "Área", width: 25 },
    { header: "Supervisor", width: 25 },
    { header: "Permisos Totales", width: 20 },
    { header: "Horas Totales", width: 20 },
    { header: "Empleados", width: 15 },
    { header: "Promedio Horas/Permiso", width: 25 },
    { header: "Promedio Permisos/Empleado", width: 30 },
  ];

  visibleAreas.forEach(area => {
    summarySheet.addRow([
      area.area,
      area.supervisor,
      Number(area.totalPermissions),
      Number(area.totalHours).toFixed(2),
      Number(area.totalEmployees),
      Number(area.averageHoursPerPermission).toFixed(2),
      Number(area.averagePermissionsPerEmployee).toFixed(2),
    ]);
  });

  // 2️⃣ Hoja Detalle Empleados
  const detailSheet = workbook.addWorksheet("Detalle por Empleado");
  detailSheet.columns = [
    { header: "Área", width: 20 },
    { header: "Empleado", width: 25 },
    { header: "Permisos Totales", width: 20 },
    { header: "Horas Totales", width: 20 },
    { header: "Horas Promedio", width: 20 },
    { header: "Promedio Área", width: 20 },
    { header: "Comparación c/Área (%)", width: 25 },
    { header: "Pendientes", width: 15 },
    { header: "Último Permiso", width: 20 },
    { header: "Lun", width: 10 },
    { header: "Mar", width: 10 },
    { header: "Mié", width: 10 },
    { header: "Jue", width: 10 },
    { header: "Vie", width: 10 },
  ];

  visibleAreas.forEach(area => {
    area.employees.forEach(emp => {
      detailSheet.addRow([
        area.area,
        emp.name,
        Number(emp.totalPermissions),
        Number(emp.totalHours).toFixed(2),
        Number(emp.averageHours).toFixed(2),
        Number(emp.areaAverage).toFixed(2),
        Number(emp.comparisonWithArea).toFixed(2),
        Number(emp.pendingPermissions),
        emp.lastPermission,
        emp.weeklyPattern.monday,
        emp.weeklyPattern.tuesday,
        emp.weeklyPattern.wednesday,
        emp.weeklyPattern.thursday,
        emp.weeklyPattern.friday,
      ]);
    });
  });

  // 3️⃣ Hoja de Permisos Aprobados
  const approvedSheet = workbook.addWorksheet("Permisos Aprobados");
  approvedSheet.columns = [
    { header: "ID", width: 10 },
    { header: "Empleado", width: 25 },
    { header: "Área", width: 20 },
    { header: "Fecha Solicitud", width: 20 },
    { header: "Inicio", width: 20 },
    { header: "Fin", width: 20 },
    { header: "Horas", width: 12 },
    { header: "Estado", width: 15 },
    { header: "Aprobado por", width: 25 },
    { header: "Motivo", width: 40 },
  ];

  visibleRequests.forEach(req => {
    approvedSheet.addRow([
      req.id,
      req.employeeName,
      req.area,
      req.requestDate,
      req.startDate,
      req.endDate,
      req.hours.toFixed(2),
      req.status,
      req.approvedBy,
      req.reason,
    ]);
  });

  // 4️⃣ Exportar
  try {
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    saveAs(blob, fileName);
  } catch (err) {
    console.error("Error al exportar:", err);
  }
};


  const getStatusText = (status: string) => {
    switch (normalizeStatus(status)) {
      case "approved":
        return "Aprobado"
      case "rejected":
        return "Rechazado"
      default:
        return "Pendiente"
    }
  }

  const getFilteredPermissionRequests = () => {
    if (!selectedEmployee) return []

    let filtered = (permissionRequests ?? []).filter((req) => req.employeeName === selectedEmployee.name)

    if (permissionRecordsFilter !== "all") {
      filtered = filtered.filter((req) => normalizeStatus(req.status) === permissionRecordsFilter)
    }

    return filtered
  }

  const getPaginatedPermissionRequests = () => {
    const filtered = getFilteredPermissionRequests()
    const startIndex = (currentPermissionPage - 1) * permissionRecordsPerPage
    return filtered.slice(startIndex, startIndex + permissionRecordsPerPage)
  }

  const getTotalPermissionPages = () => {
    return Math.ceil(getFilteredPermissionRequests().length / permissionRecordsPerPage)
  }

  const getPermissionFilterCount = (filter: string) => {
    if (!selectedEmployee) return 0
    const requests = (permissionRequests ?? []).filter((req) => req.employeeName === selectedEmployee.name)
    if (filter === "all") return requests.length
    return requests.filter((req) => normalizeStatus(req.status) === filter).length
  }

  // Ranking por permisos sobre una copia: `.sort()` directo mutaba el estado del hook.
  const topAreasByPermissions = permissionsData
    ? [...permissionsData].sort((a, b) => Number(b.totalPermissions) - Number(a.totalPermissions)).slice(0, 3)
    : []

  if (showPermissionDetail) {
    // Mientras no haya datos se muestra el esqueleto; con datos previos se mantienen al refiltrar.
    if (loading && !statistics) return <DashboardSkeleton />

    if (error) return (
      <div className="min-h-screen bg-background p-6 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-center">
          <AlertCircle className="h-12 w-12 text-red-500" />
          <h2 className="text-xl font-semibold text-gray-800">Error al cargar permisos</h2>
          <p className="text-gray-500 max-w-sm">{error}</p>
          <button onClick={() => setShowPermissionDetail(false)} className="text-blue-600 underline text-sm">Volver al resumen</button>
        </div>
      </div>
    )

    return (
      <div className="min-h-screen bg-background p-6 transition-colors duration-300">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowPermissionDetail(false)}
                className="flex items-center gap-2"
              >
                <ArrowLeft className="h-4 w-4" />
                Volver al Resumen
              </Button>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Análisis de Permisos de Empleados</h1>
                <p className="text-gray-600">Análisis detallado de permisos por área y empleado</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowFilters(!showFilters)}
                className="flex items-center gap-2"
              >
                <Filter className="h-4 w-4" />
                {showFilters ? "Ocultar Filtros" : "Mostrar Filtros"}
                {showFilters ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowAreaCards(!showAreaCards)}
                className="flex items-center gap-2"
              >
                <BarChart3 className="h-4 w-4" />
                {showAreaCards ? "Ocultar Métricas" : "Mostrar Métricas"}
                {showAreaCards ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </Button>
              <Button onClick={() => exportToExcel()} className="flex items-center gap-2">
                <Download className="h-4 w-4" />
                Exportar Análisis
              </Button>
            </div>
          </div>

          {/* Filters */}
          {showFilters && (
            <div className="flex flex-wrap items-center gap-4 mb-6 p-4 bg-white rounded-lg border shadow-sm transition-all duration-300 ease-in-out">
              <AreaFilter
                value={selectedArea}
                onChange={handleAreaChange}
                areas={availableAreas}
              />
              <PeriodFilter
                value={selectedPeriod}
                onChange={(v) => {
                  setSelectedPeriod(v);
                  if (v !== "Rango Personalizado") {
                    setCustomDateFrom("");
                    setCustomDateTo("");
                  }
                }}
                variant="attendance"
              />
              {isCustomRange && (
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-gray-500 shrink-0" />
                  <Input type="date" value={customDateFrom} onChange={(e) => setCustomDateFrom(e.target.value)} className="w-40" />
                  <span className="text-gray-500 text-sm shrink-0">—</span>
                  <Input type="date" value={customDateTo} onChange={(e) => setCustomDateTo(e.target.value)} className="w-40" />
                </div>
              )}

              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                <Input
                  placeholder="Buscar empleado..."
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setCurrentEmployeePage(1); }}
                  className="pl-10"
                />
              </div>
            </div>
          )}

          {/* Current Filter Summary */}
          {!showFilters && (
            <div className="mb-6 p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4 text-sm text-blue-800">
                  <span className="flex items-center gap-1">
                    <Building2 className="h-4 w-4" />
                    <strong>Área:</strong> {selectedArea}
                  </span>
                  {selectedSupervisor && (
                    <span className="flex items-center gap-1">
                      <UserCheck className="h-4 w-4" />
                      <strong>Supervisor:</strong> {selectedSupervisor.supervisor}
                      <button
                        type="button"
                        onClick={() => { setSelectedSupervisorId(null); setCurrentEmployeePage(1); }}
                        className="ml-1 text-xs text-blue-600 underline hover:text-blue-800"
                      >
                        Quitar
                      </button>
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Calendar className="h-4 w-4" />
                    <strong>Período:</strong>{" "}
                    {isCustomRange && customDateFrom && customDateTo ? `${customDateFrom} — ${customDateTo}` : selectedPeriod}
                  </span>
                  {searchTerm && (
                    <span className="flex items-center gap-1">
                      <Search className="h-4 w-4" />
                      <strong>Búsqueda:</strong> "{searchTerm}"
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Permission Metrics Cards */}
          {showAreaCards && permissionsData && (
            <div className="space-y-6 mb-8 transition-all duration-300 ease-in-out">
              {/* Top Level Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <Card className="bg-gradient-to-r from-blue-50 to-blue-100 border-blue-200">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-medium text-blue-800 flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      Total de Permisos
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-blue-900">
                      {permissionsData && permissionsData.reduce((acc, area) => acc + Number(area.totalPermissions), 0)}
                    </div>
                    <p className="text-sm text-blue-700">Permisos solicitados</p>
                    <div className="text-xs text-blue-600 mt-1">
                      {Math.round(
                        permissionsData.reduce((acc, area) => acc + Number(area.totalPermissions), 0) /
                        (permissionsData.reduce((acc, area) => acc + Number(area.totalEmployees), 0) || 1),
                      )}{" "}
                      promedio por empleado
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-gradient-to-r from-green-50 to-green-100 border-green-200">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-medium text-green-800 flex items-center gap-2">
                      <Timer className="h-4 w-4" />
                      Horas Totales
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-green-900">
                      {permissionsData.reduce((acc, area) => acc + Number(area.totalHours), 0)}
                    </div>
                    <p className="text-sm text-green-700">Horas de permisos</p>
                    <div className="text-xs text-green-600 mt-1">
                      {(
                        permissionsData.reduce((acc, area) => acc + Number(area.totalHours), 0) /
                        (permissionsData.reduce((acc, area) => acc + Number(area.totalPermissions), 0) || 1)
                      ).toFixed(1)}{" "}
                      horas promedio
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-gradient-to-r from-orange-50 to-orange-100 border-orange-200">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-medium text-orange-800 flex items-center gap-2">
                      <UserCheck className="h-4 w-4" />
                      Por Supervisor
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-orange-900">{permissionsData.length}</div>
                    <p className="text-sm text-orange-700">Supervisores activos</p>
                    <div className="text-xs text-orange-600 mt-1">
                      {/*
                      
                      Math.round(
                        permissionsData.reduce((acc, area) => acc + area.totalPermissions, 0) / permissionsData.length,
                      )
                      */
                      }{" "}
                      promedio por supervisor
                    </div>
                  </CardContent>
                </Card>
                

                {/*
                <Card className="bg-gradient-to-r from-purple-50 to-purple-100 border-purple-200">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-medium text-purple-800 flex items-center gap-2">
                      <AlertCircle className="h-4 w-4" />
                      Casos de Riesgo
                    </CardTitle>
                  </CardHeader>
                  
                  <CardContent>
                    <div className="text-2xl font-bold text-purple-900">
                      {permissionsData.reduce(
                        (acc, area) =>
                          acc +
                          area.employees.filter((emp) => emp.riskLevel === "red" || emp.riskLevel === "yellow").length,
                        0,
                      )}
                    </div>
                    
                    <p className="text-sm text-purple-700">Requieren atención</p>
                    <div className="text-xs text-purple-600 mt-1">
                      {permissionsData.reduce(
                        (acc, area) => acc + area.employees.filter((emp) => emp.riskLevel === "red").length,
                        0,
                      )}{" "}
                      casos críticos
                    </div>
                  </CardContent>
                  
                </Card>
                
                */}
              </div>

              {/* Area Analysis Cards */}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" />
                  Análisis por Área
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {permissionsData.map((area, index) => (
                    <Card
                      key={`${area.supervisorId ?? area.supervisor}-${index}`}
                      className={`hover:shadow-lg transition-all duration-200 cursor-pointer transform hover:scale-105 ${selectedSupervisorId !== null && selectedSupervisorId === area.supervisorId ? "ring-2 ring-blue-500 bg-blue-50 shadow-md" : "hover:bg-gray-50"
                        }`}
                      onClick={() => {
                        // Segundo click sobre la misma tarjeta deselecciona.
                        setSelectedSupervisorId((prev) => (prev === area.supervisorId ? null : area.supervisorId ?? null))
                        setCurrentEmployeePage(1)
                      }}
                    >
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <CardTitle className="text-sm font-semibold text-gray-800 truncate" title={area.supervisor}>
                              {shortSupervisorName(area.supervisor)}
                            </CardTitle>
                            <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                              <Building2 className="h-3 w-3 text-gray-400 shrink-0" />
                              <span className="truncate">{area.area}</span>
                            </p>
                          </div>
                          <UserCheck className="h-4 w-4 text-gray-400 shrink-0" />
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div className="text-center p-2 bg-blue-50 rounded">
                            <div className="font-semibold text-blue-800">{area.totalPermissions}</div>
                            <div className="text-blue-600">Permisos</div>
                          </div>
                          <div className="text-center p-2 bg-green-50 rounded">
                            <div className="font-semibold text-green-800">{area.totalHours}h</div>
                            <div className="text-green-600">Horas</div>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="flex justify-between text-sm">
                            <span className="text-gray-600">Promedio</span>
                            <span className="font-medium">{area.averagePermissionsPerEmployee}</span>
                          </div>
                          <div className="flex justify-between text-sm">
                            <span className="text-gray-600">Supervisor</span>
                            <span className="font-medium text-xs">{area.supervisor.split(" ")[0]}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t">
                          <span className="text-xs text-gray-500">{area.totalEmployees} empleados</span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>

              {/* Top Areas Analysis */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <TrendingUp className="h-5 w-5 text-red-600" />
                      Áreas con Más Permisos
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {topAreasByPermissions
                        .map((area, index) => (
                          <div key={`${area.area}-${index}`} className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 bg-red-100 rounded-full flex items-center justify-center text-sm font-bold text-red-800">
                                {index + 1}
                              </div>
                              <div>
                                <p className="font-medium text-gray-900">{area.area}</p>
                                <p className="text-sm text-gray-600">{area.averageHoursPerPermission}h promedio</p>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="font-bold text-red-800">{area.totalPermissions}</p>
                              <p className="text-xs text-red-600">permisos</p>
                            </div>
                          </div>
                        ))}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Shield className="h-5 w-5 text-green-600" />
                      Supervisores con Más Carga
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {topAreasByPermissions
                        .map((area, index) => (
                          <div
                            key={`${area.supervisor}-${index}`}
                            className="flex items-center justify-between p-3 bg-green-50 rounded-lg"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center text-sm font-bold text-green-800">
                                {index + 1}
                              </div>
                              <div>
                                <p className="font-medium text-gray-900">{area.supervisor}</p>
                                <p className="text-sm text-gray-600">{area.area}</p>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="font-bold text-green-800">{area.totalPermissions}</p>
                              <p className="text-xs text-green-600">permisos gestionados</p>
                            </div>
                          </div>
                        ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* Employee Permission Details */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                {selectedSupervisor
                  ? `Equipo de ${selectedSupervisor.supervisor} · ${selectedSupervisor.area}`
                  : `Detalle de Permisos por Empleado - ${selectedArea === "Todas" ? "Todas las Áreas" : selectedArea}`}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {/* Pagination Controls */}
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-4">
                    <Select
                      value={employeesPerPage.toString()}
                      onValueChange={(value) => {
                        setEmployeesPerPage(Number.parseInt(value))
                        setCurrentEmployeePage(1)
                      }}
                    >
                      <SelectTrigger className="w-40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="5">5 por página</SelectItem>
                        <SelectItem value="10">10 por página</SelectItem>
                        <SelectItem value="15">15 por página</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="text-sm text-gray-500">
                      Total: {visibleEmployeesCount} empleados
                    </div>
                  </div>
                </div>

                {/* Employee Permission List */}
                <div className="space-y-3">
                  {visibleAreas
                    .flatMap((area) =>
                      area.employees
                        .filter(
                          (employee) =>
                            searchTerm === "" || employee.name.toLowerCase().includes(searchTerm.toLowerCase()),
                        )
                        .map((employee) => ({ ...employee, area: area.area })),
                    )
                    .slice((currentEmployeePage - 1) * employeesPerPage, currentEmployeePage * employeesPerPage)
                    .map((employee, index) => (
                      <div
                        key={`${employee.area}-${employee.name}-${index}`}
                        className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-blue-50 hover:border-blue-200 border border-transparent transition-all duration-200 cursor-pointer"
                        onClick={() => handleEmployeeClick(employee.name)}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                            <FileText className="h-5 w-5 text-blue-600" />
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">{employee.name}</p>
                            <p className="text-sm text-gray-500">{employee.area}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-6">
                          <div className="text-center">
                            <p className="font-semibold text-lg text-blue-600">{employee.totalPermissions}</p>
                            <p className="text-xs text-gray-500">permisos</p>
                          </div>
                          <div className="text-center">
                            <p className="font-semibold text-lg text-green-600">{employee.totalHours}h</p>
                            <p className="text-xs text-gray-500">horas</p>
                          </div>
                          <div className="text-center">
                            <p className="font-semibold text-lg text-orange-600">{employee.averageHours}h</p>
                            <p className="text-xs text-gray-500">promedio</p>
                          </div>
                          <div className="text-center">
                            <p className="font-semibold text-lg text-purple-600">{employee.pendingPermissions}</p>
                            <p className="text-xs text-gray-500">pendientes</p>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>

                {/* Pagination */}
                {totalEmployeePages > 1 && (
                    <div className="flex justify-between items-center pt-4 border-t">
                      <div className="text-sm text-gray-500">
                        Mostrando {(currentEmployeePage - 1) * employeesPerPage + 1} a{" "}
                        {Math.min(currentEmployeePage * employeesPerPage, visibleEmployeesCount)} de{" "}
                        {visibleEmployeesCount} empleados
                      </div>
                      <Pagination>
                        <PaginationContent>
                          <PaginationItem>
                            <PaginationPrevious
                              onClick={() => setCurrentEmployeePage(Math.max(1, currentEmployeePage - 1))}
                              className={currentEmployeePage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                            />
                          </PaginationItem>
                          {Array.from({ length: totalEmployeePages }, (_, i) => i + 1).map((page) => (
                            <PaginationItem key={page}>
                              <PaginationLink
                                onClick={() => setCurrentEmployeePage(page)}
                                isActive={currentEmployeePage === page}
                                className="cursor-pointer"
                              >
                                {page}
                              </PaginationLink>
                            </PaginationItem>
                          ))}
                          <PaginationItem>
                            <PaginationNext
                              onClick={() => setCurrentEmployeePage(Math.min(totalEmployeePages, currentEmployeePage + 1))}
                              className={
                                currentEmployeePage === totalEmployeePages
                                  ? "pointer-events-none opacity-50"
                                  : "cursor-pointer"
                              }
                            />
                          </PaginationItem>
                        </PaginationContent>
                      </Pagination>
                    </div>
                  )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Employee Detail Modal */}
        <Dialog open={showEmployeeModal} onOpenChange={setShowEmployeeModal}>
          <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3">
                <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                  <FileText className="h-6 w-6 text-blue-600" />
                </div>
                Perfil de Permisos - {selectedEmployee?.name}
              </DialogTitle>
            </DialogHeader>

            {selectedEmployee && (
              <div className="space-y-6">
                {/* Permission Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/*
                  <Card className="bg-gradient-to-r from-blue-50 to-blue-100 border-blue-200">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-medium text-blue-800 flex items-center gap-2">
                        <FileText className="h-4 w-4" />
                        Total Permisos
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold text-blue-900">{selectedEmployee.totalPermissions}</div>
                      <p className="text-sm text-blue-700">En el año</p>
                    </CardContent>
                  </Card>
                  
                  */}

                  <Card className="bg-gradient-to-r from-green-50 to-green-100 border-green-200">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-medium text-green-800 flex items-center gap-2">
                        <Timer className="h-4 w-4" />
                        Horas Acumuladas
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold text-green-900">{selectedEmployee.totalHours}h</div>
                      <p className="text-sm text-green-700">Total de horas</p>
                    </CardContent>
                  </Card>

                  <Card className="bg-gradient-to-r from-yellow-50 to-yellow-100 border-yellow-200">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-medium text-yellow-800 flex items-center gap-2">
                        <Clock className="h-4 w-4" />
                        Último Permiso
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-lg font-bold text-yellow-900">{selectedEmployee.lastPermission}</div>
                      <p className="text-sm text-yellow-700">Fecha</p>
                    </CardContent>
                  </Card>
                  {/*
                  <Card
                    className={`bg-gradient-to-r border-2 ${selectedEmployee.riskLevel === "red"
                      ? "from-red-50 to-red-100 border-red-200"
                      : selectedEmployee.riskLevel === "yellow"
                        ? "from-yellow-50 to-yellow-100 border-yellow-200"
                        : "from-green-50 to-green-100 border-green-200"
                      }`}
                  >
                    <CardHeader className="pb-3">
                      <CardTitle
                        className={`text-sm font-medium flex items-center gap-2 ${selectedEmployee.riskLevel === "red"
                          ? "text-red-800"
                          : selectedEmployee.riskLevel === "yellow"
                            ? "text-yellow-800"
                            : "text-green-800"
                          }`}
                      >
                        <AlertCircle className="h-4 w-4" />
                        Nivel de Riesgo
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div
                        className={`text-2xl font-bold ${selectedEmployee.riskLevel === "red"
                          ? "text-red-900"
                          : selectedEmployee.riskLevel === "yellow"
                            ? "text-yellow-900"
                            : "text-green-900"
                          }`}
                      >
                        {getRiskLevelText(selectedEmployee.riskLevel)}
                      </div>
                      <p
                        className={`text-sm ${selectedEmployee.riskLevel === "red"
                          ? "text-red-700"
                          : selectedEmployee.riskLevel === "yellow"
                            ? "text-yellow-700"
                            : "text-green-700"
                          }`}
                      >
                        {selectedEmployee.pendingPermissions} pendientes
                      </p>
                    </CardContent>
                  </Card>
                  
                  */}
                </div>

                {/* Risk Level Warning */}
                {selectedEmployee.riskLevel === "red" && (
                  <Card className="bg-gradient-to-r from-red-50 to-red-100 border-red-200">
                    <CardContent className="pt-6">
                      <div className="flex items-center gap-3">
                        <AlertCircle className="h-8 w-8 text-red-600" />
                        <div>
                          <h3 className="font-semibold text-red-900">⚠️ Empleado de Alto Riesgo</h3>
                          <p className="text-red-700">
                            Este empleado tiene <strong>{selectedEmployee.totalPermissions} permisos</strong> en el
                            período actual, superando significativamente el promedio del área (
                            {selectedEmployee.areaAverage}).
                          </p>
                          <p className="text-sm text-red-600 mt-1">
                            Se recomienda una revisión individual para evaluar la situación.
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Comparison with Area Average */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <BarChart3 className="h-5 w-5" />
                      Comparativa Personal vs. Promedio del Área
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="text-center p-4 bg-blue-50 rounded-lg">
                        <div className="text-2xl font-bold text-blue-800">{selectedEmployee.totalPermissions}</div>
                        <div className="text-sm text-blue-600">Tus permisos</div>
                      </div>
                      <div className="text-center p-4 bg-gray-50 rounded-lg">
                        <div className="text-2xl font-bold text-gray-800">{selectedEmployee.areaAverage}</div>
                        <div className="text-sm text-gray-600">Promedio en {selectedEmployee.area}</div>
                      </div>
                      <div className="text-center p-4 bg-purple-50 rounded-lg">
                        <div className="text-2xl font-bold text-purple-800">
                          {selectedEmployee.comparisonWithArea > 0 ? "+" : ""}
                          {selectedEmployee.comparisonWithArea}
                        </div>
                        <div className="text-sm text-purple-600">Diferencia</div>
                      </div>
                    </div>
                    <div className="mt-4 p-3 bg-blue-50 rounded-lg">
                      <p className="text-sm text-blue-800">
                        {selectedEmployee.comparisonWithArea > 0
                          ? "📊 Este empleado está por encima del promedio de su área. Considerar revisión individual."
                          : selectedEmployee.comparisonWithArea < 0
                            ? "✅ Este empleado está por debajo del promedio de su área."
                            : "✅ Este empleado está en línea con el promedio de su área."}
                      </p>
                    </div>
                  </CardContent>
                </Card>

                {/* Monthly Usage Chart */}
                <Card>
                  {
                    /*
                    
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <BarChart3 className="h-5 w-5" />
                      Evolución Mensual de Permisos (2024)
                    </CardTitle>
                  </CardHeader>
                    */
                  }
                  {/*
                  <CardContent>
                    <div className="space-y-3">
                      {selectedEmployee.monthlyData.map((month) => (
                        <div key={month.month} className="flex items-center gap-4">
                          <div className="w-12 text-sm font-medium text-gray-600">{month.month}</div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 bg-gray-200 rounded-full h-6 relative">
                                <div
                                  className="bg-blue-500 h-6 rounded-full flex items-center justify-center text-white text-xs font-medium"
                                  style={{
                                    width: `${Math.max((month.permissions / 5) * 100, month.permissions > 0 ? 20 : 0)}%`,
                                  }}
                                >
                                  {month.permissions > 0 && month.permissions}
                                </div>
                              </div>
                              <div className="w-20 text-sm text-gray-600">
                                {month.permissions} ({month.hours}h)
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                  
                  */}
                </Card>

                {/* Weekly Pattern */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <CalendarDays className="h-5 w-5" />
                      Patrón Semanal de Permisos
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-5 gap-4">
                      {Object.entries(selectedEmployee.weeklyPattern).map(([day, count]) => (
                        <div key={day} className="text-center p-3 bg-gray-50 rounded-lg">
                          <div className="text-lg font-bold text-gray-800">{count}</div>
                          <div className="text-xs text-gray-600 capitalize">
                            {day === "monday"
                              ? "Lun"
                              : day === "tuesday"
                                ? "Mar"
                                : day === "wednesday"
                                  ? "Mié"
                                  : day === "thursday"
                                    ? "Jue"
                                    : "Vie"}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 p-3 bg-yellow-50 rounded-lg">
                      {
                        /* 
                      <p className="text-sm text-yellow-800">
                        <strong>Días con más permisos:</strong> {selectedEmployee.frequentDates.join(", ")}
                      </p>
                        */
                      }
                    </div>
                  </CardContent>
                </Card>

                {/* Permission History */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <FileText className="h-5 w-5" />
                      Historial de Solicitudes de Permisos
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {/* Filter Controls */}
                      <div className="flex flex-wrap gap-4 items-center">
                        <Select value={permissionRecordsFilter} onValueChange={setPermissionRecordsFilter}>
                          <SelectTrigger className="w-48">
                            <SelectValue placeholder="Filtrar por estado" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Todas ({getPermissionFilterCount("all")})</SelectItem>
                            <SelectItem value="approved">Aprobadas ({getPermissionFilterCount("approved")})</SelectItem>
                            <SelectItem value="pending">Pendientes ({getPermissionFilterCount("pending")})</SelectItem>
                            <SelectItem value="rejected">
                              Rechazadas ({getPermissionFilterCount("rejected")})
                            </SelectItem>
                          </SelectContent>
                        </Select>

                        <Select
                          value={permissionRecordsPerPage.toString()}
                          onValueChange={(value) => setPermissionRecordsPerPage(Number.parseInt(value))}
                        >
                          <SelectTrigger className="w-32">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="5">5 por página</SelectItem>
                            <SelectItem value="10">10 por página</SelectItem>
                            <SelectItem value="15">15 por página</SelectItem>
                          </SelectContent>
                        </Select>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setPermissionRecordsFilter("all")
                            setCurrentPermissionPage(1)
                          }}
                          className="flex items-center gap-2"
                        >
                          <XCircle className="h-4 w-4" />
                          Limpiar Filtros
                        </Button>
                      </div>

                      {/* Records Table */}
                      <div className="border rounded-lg">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Fecha Solicitud</TableHead>
                              <TableHead>Período</TableHead>
                              <TableHead>Horas</TableHead>
                              <TableHead>Estado</TableHead>
                              <TableHead>Motivo</TableHead>
                              <TableHead>Aprobado Por</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {getPaginatedPermissionRequests().map((request) => {
                              const reqDate = formatDateTime(request.requestDate);
                              const startDate = formatDateTime(request.startDate);
                              const endDate = formatDateTime(request.endDate);
                              
                              return (
                                <TableRow key={request.id}>
                                  <TableCell>
                                    <div className="flex flex-col gap-0.5">
                                      <span className="font-semibold text-gray-900 text-sm leading-tight">
                                        {reqDate.date}
                                      </span>
                                      <span className="inline-flex w-fit items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-gray-100 text-gray-500">
                                        {reqDate.time}
                                      </span>
                                    </div>
                                  </TableCell>
                                  <TableCell>
                                    {request.startDate === request.endDate ? (
                                      <div className="flex flex-col gap-0.5">
                                        <span className="font-semibold text-gray-900 text-sm leading-tight">
                                          {startDate.date}
                                        </span>
                                        <span className="inline-flex w-fit items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-gray-100 text-gray-500">
                                          {startDate.time}
                                        </span>
                                      </div>
                                    ) : (
                                      <div className="flex flex-col gap-1">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider w-8">Inicio</span>
                                          <div className="flex items-center gap-1.5 bg-blue-50/50 px-2 py-0.5 rounded border border-blue-100/50">
                                            <span className="font-semibold text-gray-900 text-xs">
                                              {startDate.date}
                                            </span>
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium bg-white text-gray-500 shadow-sm border border-gray-100">
                                              {startDate.time}
                                            </span>
                                          </div>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider w-8">Fin</span>
                                          <div className="flex items-center gap-1.5 bg-blue-50/50 px-2 py-0.5 rounded border border-blue-100/50">
                                            <span className="font-semibold text-gray-900 text-xs">
                                              {endDate.date}
                                            </span>
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium bg-white text-gray-500 shadow-sm border border-gray-100">
                                              {endDate.time}
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    )}
                                  </TableCell>
                                  <TableCell className="text-center">{request.hours}h</TableCell>
                                  <TableCell>
                                    <div className="flex items-center gap-2">
                                      {getStatusIcon(request.status)}
                                      <span className={getStatusColor(request.status)}>
                                        {getStatusText(request.status)}
                                      </span>
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-sm">{request.reason}</TableCell>
                                  <TableCell className="text-sm">{request.approvedBy || "-"}</TableCell>
                                </TableRow>
                              );
                            })}
                            {getPaginatedPermissionRequests().length === 0 && (
                              <TableRow>
                                <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                                  No se encontraron solicitudes con los filtros aplicados
                                </TableCell>
                              </TableRow>
                            )}
                          </TableBody>
                        </Table>
                      </div>

                      {/* Pagination */}
                      {getTotalPermissionPages() > 1 && (
                        <div className="flex justify-between items-center">
                          <div className="text-sm text-gray-500">
                            Mostrando {(currentPermissionPage - 1) * permissionRecordsPerPage + 1} a{" "}
                            {Math.min(
                              currentPermissionPage * permissionRecordsPerPage,
                              getFilteredPermissionRequests().length,
                            )}{" "}
                            de {getFilteredPermissionRequests().length} solicitudes
                          </div>
                          <Pagination>
                            <PaginationContent>
                              <PaginationItem>
                                <PaginationPrevious
                                  onClick={() => setCurrentPermissionPage(Math.max(1, currentPermissionPage - 1))}
                                  className={
                                    currentPermissionPage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"
                                  }
                                />
                              </PaginationItem>
                              {Array.from({ length: getTotalPermissionPages() }, (_, i) => i + 1).map((page) => (
                                <PaginationItem key={page}>
                                  <PaginationLink
                                    onClick={() => setCurrentPermissionPage(page)}
                                    isActive={currentPermissionPage === page}
                                    className="cursor-pointer"
                                  >
                                    {page}
                                  </PaginationLink>
                                </PaginationItem>
                              ))}
                              <PaginationItem>
                                <PaginationNext
                                  onClick={() =>
                                    setCurrentPermissionPage(
                                      Math.min(getTotalPermissionPages(), currentPermissionPage + 1),
                                    )
                                  }
                                  className={
                                    currentPermissionPage === getTotalPermissionPages()
                                      ? "pointer-events-none opacity-50"
                                      : "cursor-pointer"
                                  }
                                />
                              </PaginationItem>
                            </PaginationContent>
                          </Pagination>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    )
  }

  return null
}
