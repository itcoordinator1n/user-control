// ─── Asistencias ────────────────────────────────────────────────────────────

/** Approved permission that covers (or overlaps) an attendance record's day. */
export interface PermissionInfo {
  id: number;
  /** "HH:mm" — null means the permission covers the full work day */
  startTime: string | null;
  endTime: string | null;
  reason: string;
  /**
   * Qué parte de la jornada cubre el permiso, resuelto en el backend contra el
   * horario del área. Lo que importa no es la duración sino si solapa la entrada
   * o la salida: un permiso de 14:45 a 15:45 no dice nada sobre la hora de llegada.
   */
  type?: "full_day" | "covers_entry" | "covers_exit" | "midday" | null;
}

export interface AttendanceRecord {
  id: string | null;
  date: string;
  entryTime: string | null;
  exitTime: string | null;
  /**
   * Estado del día, ya resuelto por el backend cruzando marcaje, horario, permiso,
   * vacación y feriado. El cliente no lo recalcula: hacerlo obligaba a duplicar aquí
   * el horario del área y las dos copias se desincronizaban.
   */
  status:
    | "on_time"
    | "late"
    | "early_departure"
    | "absent"
    | "incomplete"
    | "early_arrival"
    | "extra_day"
    // Justificados por una solicitud aprobada
    | "on_vacation"
    | "permitted_absence"
    | "permitted_late"
    | "permitted_early_departure";
  notes?: string;
  /** Approved permission that applies to this day, if any. */
  permission?: PermissionInfo | null;
  /** Active vacation request that covers this day. */
  vacation?: { id: string; startDate: string; endDate: string } | null;
  /** Public or company holiday on this day. */
  holiday?: { name: string; isNational: boolean } | null;
  /** Horas fuera de jornada de ese día, en bloques de media hora. */
  overtimeHours?: number;
  /** Motivo al que se destinan esas horas ese día, si hay una política vigente. */
  overtimePolicy?: TimePolicyRef | null;
}

export interface RecordsPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Per-weekday count used for the distribution mini-charts. */
export interface WeeklyDayCount {
  monday: number;
  tuesday: number;
  wednesday: number;
  thursday: number;
  friday: number;
}

/** Destino acordado para las horas fuera de jornada de una persona. */
export interface TimePolicyRef {
  id: number;
  nombre: string;
  tipo: "pago_vacaciones" | "horas_extra";
  hours?: number;
}

/**
 * Horas acumuladas después de la hora de salida, en bloques de media hora.
 * `assigned` es la parte cubierta por alguna política; el resto solo se informa.
 */
export interface TimeBank {
  hours: number;
  assigned: number;
  policies: TimePolicyRef[];
}

/** Días justificados, desglosados por motivo. */
export interface ExcusedDays {
  vacation: number;
  permit: number;
  holiday: number;
  total: number;
}

export interface EmployeeProfile {
  id: string | null;
  name: string;
  area: string;
  supervisor: string;
  position: string;
  attendanceRate: number;
  lateArrivals: number;
  absences: number;
  /**
   * Días que NO entran al denominador del porcentaje, con su motivo. Explican por qué
   * los días evaluados son menos que los días hábiles del período.
   */
  excusedDays: ExcusedDays;
  /** Horas fuera de jornada del período y a qué se destinan. */
  timeBank?: TimeBank;
  records: AttendanceRecord[];   // current page only
  pagination: RecordsPagination; // server-side pagination info
  /** Full-history distribution by weekday — computed by backend, not affected by page/filter. */
  weeklyDistribution: {
    absences: WeeklyDayCount;
    lateArrivals: WeeklyDayCount;
    incomplete: WeeklyDayCount;
    onTime: WeeklyDayCount;
  };
}

export interface AttendanceDataInterface {
  area: string;
  total: number;
  present: number;
  percentage: number;
  trend: number;
  employees: { name: string; key?: string; attendance: number; status: string }[];
}

// ─── Vacaciones ─────────────────────────────────────────────────────────────

export interface VacationRequest {
  id: string;
  requestDate: string;
  startDate: string;
  endDate: string;
  daysRequested: number;
  /** El backend lo manda en español; datos viejos vienen en inglés. Normalizar con `normalizeStatus`. */
  status: "approved" | "rejected" | "pending" | "Aprobada" | "Rechazada" | "Pendiente";
  reason: string;
  approvedBy?: string;
}

export interface EmployeeVacationProfile {
  id: string;
  name: string;
  area: string;
  position: string;
  daysUsed: number;
  daysAccumulated: number;
  requests: VacationRequest[];
  areaAverage: number;
}

export interface VacationDataInterface {
  area: string;
  totalEmployees: number;
  daysUsed: number;
  averageDaysPerEmployee: number;
  accumulatedDays: number;
  trend: number;
  employees: {
    name: string;
    /** Slug con el que se indexa `profiles`; si falta, el cliente lo deriva del nombre. */
    key?: string;
    daysUsed: number;
    daysAccumulated: number;
  }[];
}

/** Solicitud aprobada que solapa el mes del reporte mensual. */
export interface VacationMonthlyRequest {
  id: number;
  startDate: string; // "YYYY-MM-DD"
  endDate: string;   // "YYYY-MM-DD"
  /** Días hábiles de la solicitud que caen dentro del mes consultado. */
  daysInMonth: number;
  /** Días hábiles de la solicitud completa (puede cruzar de mes). */
  totalDays: number;
}

export interface VacationMonthlyEmployee {
  employeeId: number;
  name: string;
  area: string;
  /** Slug con el que se indexa `profiles` de get-vacation-stats. */
  key: string;
  days: number;
  requests: VacationMonthlyRequest[];
}

export interface VacationMonthlyArea {
  area: string;
  employees: number;
  days: number;
}

/** Respuesta de GET /api/permissions/vacation-monthly-report. */
export interface VacationMonthlyReport {
  year: number;
  month: number;
  totalDays: number;
  totalEmployees: number;
  byArea: VacationMonthlyArea[];
  employees: VacationMonthlyEmployee[];
}

// ─── Permisos ────────────────────────────────────────────────────────────────

export type PermissionRequestsType = {
  approvedBy: string;
  area: string;
  employeeName: string;
  endDate: string;
  hours: number;
  id: number;
  reason: string;
  requestDate: string;
  startDate: string;
  status: string;
  /** Id del jefe del empleado; opcional porque el backend viejo no lo manda. */
  supervisorId?: number;
};

export type PermissionsDataType = {
  area: string;
  averageHoursPerPermission: number;
  averagePermissionsPerEmployee: number;
  employees: {
    areaAverage: number;
    averageHours: number;
    comparisonWithArea: number;
    lastPermission: string;
    name: string;
    pendingPermissions: number;
    totalHours: number;
    totalPermissions: number;
    weeklyPattern: {
      friday: string;
      monday: string;
      thursday: string;
      tuesday: string;
      wednesday: string;
    };
    // Campos que el backend no manda hoy; la vista los trata como opcionales.
    riskLevel?: string;
    monthlyData?: { month: string; permissions: number; hours: number }[];
    frequentDates?: string[];
  }[];
  supervisor: string;
  /** Id del supervisor: cada entrada es un equipo, no un área. */
  supervisorId?: number;
  totalEmployees: number;
  totalHours: number;
  totalPermissions: number;
};

// ─── Resumen principal (cards) ───────────────────────────────────────────────

export type DashboardView = "attendance" | "vacations" | "permissions" | "hr-admin";

// ─── HR Admin ────────────────────────────────────────────────────────────────

export interface AreaSchedule {
  /** id de la fila en area_schedules; null si el área aún no tiene horario. */
  id?: number | null;
  areaId?: number;
  area: string;
  startTime: string;   // "HH:mm" local
  endTime: string;     // "HH:mm" local
  graceMins: number;
  /**
   * Grupo con el que comparte jornada. Cuando lo tiene, las horas de arriba son las
   * del grupo: son las que aplican de verdad al calcular la asistencia.
   */
  grupoId?: number | null;
  grupo?: string | null;
  /** El área trabaja sábado: el sábado cuenta como día de vacaciones. */
  worksSaturday?: boolean;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface HolidayConfig {
  id: number;
  date: string;        // "YYYY-MM-DD"
  name: string;
  isNational: boolean;
  areas: string[];     // empty = applies to all areas
  /** La empresa carga este feriado a vacaciones (el empleado gasta un día). */
  chargeVacation?: boolean;
}

/**
 * Un horario distinto al del área. Es una de dos cosas, nunca las dos:
 *   · `date` con valor    → vale solo para ese día
 *   · `weekdays` con valor → se repite esos días de la semana, indefinidamente
 * Lo segundo existe porque hay gente con un patrón fijo (entra más tarde y sale más
 * temprano todos los martes y viernes) que sería inviable cargar fecha por fecha.
 */
export interface ScheduleException {
  id: number;
  areaId?: number;
  area: string;
  /**
   * A quién aplica. null = a toda el área, que es como funcionaban todas hasta ahora.
   * Con un empleado, solo a esa persona, y manda sobre la excepción del área: sirve
   * para quien tiene horario distinto en días distintos.
   */
  employeeId?: number | null;
  employeeName?: string | null;
  /** "YYYY-MM-DD". null cuando la regla es semanal. */
  date: string | null;
  /** Días en que se repite, con la convención de Date.getDay(): 0=domingo … 6=sábado. */
  weekdays?: number[] | null;
  entryTime: string | null;   // "HH:mm" — null = keep area default
  exitTime: string | null;    // "HH:mm" — null = keep area default
  reason: string;
  status: "active" | "paused";
  createdAt: string;
  createdBy?: string;
}

export interface PayHoursException {
  id: number;
  date: string;          // "YYYY-MM-DD"
  employeeId?: number;   // FK al empleado (resuelto por backend)
  employeeKey?: string;  // Identificador textual (EMP-001)
  employeeName: string;  // devuelto por el JOIN — solo lectura
  area: string;          // nombre del área
  reason: string;
  status: "pending" | "approved" | "rejected";
  approvedBy?: string;
  createdAt: string;
}
