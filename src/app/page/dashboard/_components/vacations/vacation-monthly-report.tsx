"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import {
  AlertCircle,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Plane,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useVacationMonthlyReport } from "../../_hooks/use-vacation-monthly-report";
import type { VacationMonthlyRequest } from "../../_types/dashboard.types";

interface VacationMonthlyReportProps {
  /** Área a filtrar; null = todas las que el alcance permita. */
  area: string | null;
  /** Abre el perfil existente del empleado (mismo handler que la lista principal). */
  onEmployeeClick: (employee: { name: string; key?: string }) => void;
}

/** "2026-11-10" → Date local sin desplazamiento de huso. */
function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("T")[0].split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Primera letra en mayúscula: date-fns con locale `es` devuelve "noviembre 2026". */
function capitalizar(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Días con decimales solo si hacen falta: 5 → "5", 2.5 → "2.5". */
function fmtDias(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** Rango de una solicitud: "10 nov – 14 nov" o "10 nov" si es un solo día. */
function fmtRango(r: VacationMonthlyRequest) {
  const ini = format(parseISODate(r.startDate), "d MMM", { locale: es });
  const fin = format(parseISODate(r.endDate), "d MMM", { locale: es });
  return ini === fin ? ini : `${ini} – ${fin}`;
}

/** "5 días" o "3 de 8 días" cuando la solicitud cruza de mes. */
function fmtDiasSolicitud(r: VacationMonthlyRequest) {
  const unidad = r.daysInMonth === 1 ? "día" : "días";
  if (r.totalDays > r.daysInMonth) return `${fmtDias(r.daysInMonth)} de ${fmtDias(r.totalDays)} días`;
  return `${fmtDias(r.daysInMonth)} ${unidad}`;
}

export function VacationMonthlyReport({ area, onEmployeeClick }: VacationMonthlyReportProps) {
  const hoy = new Date();
  const [year, setYear] = useState(hoy.getFullYear());
  const [month, setMonth] = useState(hoy.getMonth() + 1); // 1-12
  const [exporting, setExporting] = useState(false);

  const { data, loading, error } = useVacationMonthlyReport(true, year, month, area);

  const etiquetaMes = useMemo(
    () => capitalizar(format(new Date(year, month - 1, 1), "MMMM yyyy", { locale: es })),
    [year, month],
  );
  const valorInputMes = `${year}-${String(month).padStart(2, "0")}`;

  const irMes = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  };

  const onInputMes = (value: string) => {
    // El input type="month" entrega "YYYY-MM"; vacío cuando el usuario borra el valor.
    const m = /^(\d{4})-(\d{2})$/.exec(value);
    if (!m) return;
    setYear(Number(m[1]));
    setMonth(Number(m[2]));
  };

  const empleados = data?.employees ?? [];
  const promedio = data && data.totalEmployees > 0 ? data.totalDays / data.totalEmployees : 0;

  const handleExport = async () => {
    if (!data || !empleados.length) return;
    setExporting(true);
    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Infarma RRHH";

      // ── Hoja 1: detalle por empleado + fila de total ──────────────────────
      const hoja = workbook.addWorksheet(`Vacaciones ${etiquetaMes}`);
      hoja.addTable({
        name: "VacacionesMes",
        ref: "A1",
        headerRow: true,
        totalsRow: true,
        style: { theme: "TableStyleMedium2", showRowStripes: true },
        columns: [
          { name: "Empleado", filterButton: true, totalsRowLabel: "Total" },
          { name: "Área", filterButton: true, totalsRowFunction: "count" },
          { name: "Días en el mes", totalsRowFunction: "sum" },
          { name: "Solicitudes", totalsRowLabel: "" },
        ],
        rows: empleados.map((e) => [
          e.name,
          e.area,
          e.days,
          e.requests.map((r) => `${fmtRango(r)} (${fmtDiasSolicitud(r)})`).join("; "),
        ]),
      });
      hoja.columns = [{ width: 32 }, { width: 22 }, { width: 16 }, { width: 60 }];

      // ── Hoja 2: desglose por área ─────────────────────────────────────────
      const porArea = workbook.addWorksheet("Por área");
      porArea.addTable({
        name: "VacacionesPorArea",
        ref: "A1",
        headerRow: true,
        totalsRow: true,
        style: { theme: "TableStyleLight9", showRowStripes: true },
        columns: [
          { name: "Área", filterButton: true, totalsRowLabel: "Total" },
          { name: "Empleados", totalsRowFunction: "sum" },
          { name: "Días", totalsRowFunction: "sum" },
        ],
        rows: data.byArea.map((a) => [a.area, a.employees, a.days]),
      });
      porArea.columns = [{ width: 28 }, { width: 14 }, { width: 12 }];

      // ── Hoja 3: una fila por solicitud, para filtrar en Excel quién y cuándo ──
      const solicitudes = workbook.addWorksheet("Solicitudes");
      solicitudes.addTable({
        name: "VacacionesSolicitudes",
        ref: "A1",
        headerRow: true,
        totalsRow: true,
        style: { theme: "TableStyleLight9", showRowStripes: true },
        columns: [
          { name: "Empleado", filterButton: true, totalsRowLabel: "Total" },
          { name: "Área", filterButton: true },
          { name: "Inicio", filterButton: true },
          { name: "Fin" },
          { name: "Días en el mes", totalsRowFunction: "sum" },
          { name: "Días de la solicitud", totalsRowFunction: "sum" },
        ],
        rows: empleados.flatMap((e) =>
          e.requests.map((r) => [e.name, e.area, r.startDate, r.endDate, r.daysInMonth, r.totalDays]),
        ),
      });
      solicitudes.columns = [{ width: 32 }, { width: 22 }, { width: 14 }, { width: 14 }, { width: 16 }, { width: 20 }];

      const buf = await workbook.xlsx.writeBuffer();
      saveAs(
        new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        `vacaciones_${valorInputMes}.xlsx`,
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <Card className="mt-6">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5" />
            Reporte mensual
            {area && <span className="text-sm font-normal text-gray-500">— {area}</span>}
          </CardTitle>

          <div className="flex flex-wrap items-center gap-2">
            {/* Selector de mes: flechas + etiqueta + input nativo para saltar lejos */}
            <div className="flex items-center gap-1 rounded-lg border bg-white p-1">
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => irMes(-1)} aria-label="Mes anterior">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="min-w-[9rem] text-center text-sm font-medium text-gray-800">{etiquetaMes}</span>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => irMes(1)} aria-label="Mes siguiente">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <Input
              type="month"
              value={valorInputMes}
              onChange={(e) => onInputMes(e.target.value)}
              className="w-44"
              aria-label="Elegir mes"
            />
            <Button
              variant="outline"
              size="sm"
              className="flex items-center gap-2"
              onClick={handleExport}
              disabled={loading || exporting || !empleados.length}
            >
              <Download className="h-4 w-4" />
              {exporting ? "Exportando…" : "Exportar Excel"}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {loading && (
          // Skeleton local: no oculta el resto de la vista mientras cambia el mes.
          <div className="space-y-4" aria-busy="true">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-24 rounded-lg" />
              ))}
            </div>
            <Skeleton className="h-48 rounded-lg" />
          </div>
        )}

        {!loading && error && (
          <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>No se pudo cargar el reporte de {etiquetaMes}: {error}</span>
          </div>
        )}

        {!loading && !error && data && empleados.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-10 text-center text-gray-500">
            <Plane className="h-10 w-10 text-gray-300" />
            <p className="font-medium text-gray-700">Nadie tomó vacaciones en {etiquetaMes}</p>
            <p className="text-sm">No hay solicitudes aprobadas con días hábiles dentro de este mes.</p>
          </div>
        )}

        {!loading && !error && data && empleados.length > 0 && (
          <>
            {/* Cards de resumen */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Card className="bg-gradient-to-r from-blue-50 to-blue-100 border-blue-200">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-medium text-blue-800">
                    <CalendarDays className="h-4 w-4" />
                    Días de vacaciones
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-blue-900">{fmtDias(data.totalDays)}</div>
                  <p className="text-sm text-blue-700">Días hábiles en {etiquetaMes}</p>
                </CardContent>
              </Card>
              <Card className="bg-gradient-to-r from-green-50 to-green-100 border-green-200">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-medium text-green-800">
                    <Users className="h-4 w-4" />
                    Empleados
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-green-900">{data.totalEmployees}</div>
                  <p className="text-sm text-green-700">Con vacaciones este mes</p>
                </CardContent>
              </Card>
              <Card className="bg-gradient-to-r from-orange-50 to-orange-100 border-orange-200">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-medium text-orange-800">
                    <Plane className="h-4 w-4" />
                    Promedio
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-orange-900">{promedio.toFixed(1)}</div>
                  <p className="text-sm text-orange-700">Días por empleado</p>
                </CardContent>
              </Card>
            </div>

            {/* Desglose por área: solo cuando no hay un área ya filtrada o hay más de una */}
            {data.byArea.length > 1 && (
              <div>
                <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-700">
                  <Building2 className="h-4 w-4" />
                  Por área
                </h4>
                <div className="overflow-hidden rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Área</TableHead>
                        <TableHead className="text-right">Empleados</TableHead>
                        <TableHead className="text-right">Días</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.byArea.map((a) => (
                        <TableRow key={a.area}>
                          <TableCell className="font-medium">{a.area}</TableCell>
                          <TableCell className="text-right">{a.employees}</TableCell>
                          <TableCell className="text-right">{fmtDias(a.days)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {/* Tabla de empleados */}
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Empleado</TableHead>
                    <TableHead>Área</TableHead>
                    <TableHead className="text-right">Días en el mes</TableHead>
                    <TableHead>Solicitudes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {empleados.map((e) => (
                    <TableRow key={e.employeeId}>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => onEmployeeClick({ name: e.name, key: e.key })}
                          className="flex items-center gap-2 text-left font-medium text-gray-900 hover:text-blue-700 hover:underline"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100">
                            <Plane className="h-4 w-4 text-blue-600" />
                          </span>
                          {e.name}
                        </button>
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">{e.area}</TableCell>
                      <TableCell className="text-right text-lg font-semibold text-blue-600">{fmtDias(e.days)}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1.5">
                          {e.requests.map((r) => (
                            <span
                              key={r.id}
                              className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-xs text-gray-700"
                              title={`${r.startDate} → ${r.endDate}`}
                            >
                              <span className="font-medium">{fmtRango(r)}</span>
                              <span className="text-gray-500">· {fmtDiasSolicitud(r)}</span>
                            </span>
                          ))}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-gray-50 font-semibold">
                    <TableCell>Total</TableCell>
                    <TableCell className="text-sm text-gray-600">
                      {data.totalEmployees} {data.totalEmployees === 1 ? "empleado" : "empleados"}
                    </TableCell>
                    <TableCell className="text-right text-blue-700">{fmtDias(data.totalDays)}</TableCell>
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
