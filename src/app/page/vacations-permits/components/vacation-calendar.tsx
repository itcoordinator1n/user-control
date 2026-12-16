"use client"

import { useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useHolidays } from "../_hooks/use-holidays"
import { aISO, contarDiasHabiles, contarDiasTotales, esDiaQueCuenta } from "../_lib/dias-habiles"

interface VacationCalendarProps {
  startDate?: Date
  endDate?: Date
  onDateRangeChange?: (startDate: Date | null, endDate: Date | null) => void
  setHalfDay: (halfDay: boolean) => void
  halfDay?: boolean
  availableDays?: number
}

export function VacationCalendar({ startDate, endDate, onDateRangeChange, availableDays = 0,setHalfDay,halfDay }: VacationCalendarProps) {
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [selectingStart, setSelectingStart] = useState(true)
  // Feriados generales: se marcan en la cuadrícula y no cuentan como día laborable,
  // igual que un domingo (o un sábado si el área no trabaja sábado). Los cargados a
  // vacaciones sí se descuentan y van en ámbar. Sí pueden quedar dentro del rango.
  const { feriados, nombres, cargadosAVacaciones, trabajaSabado } = useHolidays()

  const monthNames = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ]

  const dayNames = ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sa"]

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear()
    const month = date.getMonth()
    const firstDay = new Date(year, month, 1)
    const lastDay = new Date(year, month + 1, 0)
    const daysInMonth = lastDay.getDate()
    const startingDayOfWeek = firstDay.getDay()

    const days = []

    // Add empty cells for days before the first day of the month
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null)
    }

    // Add days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(new Date(year, month, day))
    }

    return days
  }

  const isDateInRange = (date: Date) => {
    if (!startDate || !endDate) return false
    return date >= startDate && date <= endDate
  }

  const isDateSelected = (date: Date) => {
    if (!startDate && !endDate) return false
    return (startDate && date.getTime() === startDate.getTime()) || (endDate && date.getTime() === endDate.getTime())
  }

  const handleDateClick = (date: Date) => {
    if (selectingStart || !startDate) {
      onDateRangeChange?.(date, date)
      setSelectingStart(false)
    } else {
      if (date < startDate) {
        onDateRangeChange?.(date, startDate)
      } else {
        onDateRangeChange?.(startDate, date)
      }
      setSelectingStart(true)
    }
  }

  const navigateMonth = (direction: "prev" | "next") => {
    setCurrentMonth((prev) => {
      const newMonth = new Date(prev)
      if (direction === "prev") {
        newMonth.setMonth(prev.getMonth() - 1)
      } else {
        newMonth.setMonth(prev.getMonth() + 1)
      }
      return newMonth
    })
  }

  const clearSelection = () => {
    onDateRangeChange?.(null, null)
    setSelectingStart(true)
  }

  const nombreFeriado = (date: Date): string | undefined => nombres.get(aISO(date))
  const esCargadoAVacaciones = (date: Date): boolean => cargadosAVacaciones.has(aISO(date))

  const days = getDaysInMonth(currentMonth)
  const isSingleDay = startDate && endDate && startDate.getTime() === endDate.getTime()
  const halfDayMultiplier = halfDay && isSingleDay ? 0.5 : 1

  const totalDays = startDate && endDate
    ? contarDiasTotales(startDate, endDate) * halfDayMultiplier
    : 0

  // Mismo helper que la vista previa, la tabla y el modal del jefe.
  const workDays = startDate && endDate
    ? contarDiasHabiles(startDate, endDate, feriados, trabajaSabado) * halfDayMultiplier
    : 0
  return (
    <div className="space-y-4">
      <div className="text-center">
        <div className="flex items-center justify-between mb-4">
          <Button variant="ghost" size="sm" onClick={() => navigateMonth("prev")}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <h3 className="font-medium">
            {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
          </h3>
          <Button variant="ghost" size="sm" onClick={() => navigateMonth("next")}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid grid-cols-7 gap-0.5 sm:gap-1 mb-2">
          {dayNames.map((day) => (
            <div key={day} className="text-[10px] sm:text-xs font-medium text-gray-500 p-1 sm:p-2">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
          {days.map((day, index) => {
            const feriado = day ? nombreFeriado(day) : undefined
            const cargado = day ? esCargadoAVacaciones(day) : false
            // Sábado que no cuenta (el área no trabaja sábado) o domingo: se atenúa.
            const noCuenta = day ? !esDiaQueCuenta(day, trabajaSabado) : false
            const title = feriado
              ? cargado ? `${feriado} — Se descuenta de vacaciones` : feriado
              : undefined
            return (
              <div key={index} className="aspect-square">
                {day && (
                  <button
                    onClick={() => handleDateClick(day)}
                    title={title}
                    aria-label={feriado ? `${day.getDate()}, feriado: ${title}` : undefined}
                    className={cn(
                      "w-full h-full text-xs sm:text-sm rounded hover:bg-blue-100 transition-colors",
                      noCuenta && !feriado && "text-gray-400",
                      // Feriado: fondo propio; el rango y la selección pintan encima.
                      feriado && !cargado && "bg-rose-50 text-rose-700 font-medium",
                      feriado && cargado && "bg-amber-50 text-amber-700 font-medium",
                      isDateInRange(day) && !isDateSelected(day) && "bg-blue-100",
                      isDateSelected(day) && "bg-yellow-400 text-white font-medium",
                    )}
                  >
                    {day.getDate()}
                  </button>
                )}
              </div>
            )
          })}
        </div>
        {(feriados.size > 0 || cargadosAVacaciones.size > 0 || trabajaSabado) && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] sm:text-xs text-gray-500">
            {feriados.size > 0 && (
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded bg-rose-50 border border-rose-200" />
                Feriado (no cuenta como día laborable)
              </span>
            )}
            {cargadosAVacaciones.size > 0 && (
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded bg-amber-50 border border-amber-200" />
                Feriado cargado a vacaciones (se descuenta)
              </span>
            )}
            {trabajaSabado && <span>Tu área trabaja sábado: el sábado cuenta como día laborable</span>}
          </div>
        )}
      </div>

      <div className="space-y-2 text-xs sm:text-sm">
        <div className="flex justify-between">
          <span>Fecha inicio:</span>
          <span className="text-blue-600 font-medium">
            {startDate ? `${startDate.getDate().toString().padStart(2, '0')}/${(startDate.getMonth() + 1).toString().padStart(2, '0')}/${startDate.getFullYear()}` : "No seleccionada"}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Fecha fin:</span>
          <span className="text-blue-600 font-medium">
            {endDate ? `${endDate.getDate().toString().padStart(2, '0')}/${(endDate.getMonth() + 1).toString().padStart(2, '0')}/${endDate.getFullYear()}` : "No seleccionada"}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Días totales:</span>
          <span className="font-medium">{totalDays}</span>
        </div>
        <div className="flex justify-between">
          <span>Días laborables:</span>
          <span className="bg-blue-600 text-white px-2 py-0.5 rounded text-[10px] sm:text-xs font-medium">
            {workDays}
          </span>
        </div>
      </div>
      
      {
        startDate?.getTime() == endDate?.getTime() && startDate!=undefined?  (
          <div className="p-3 sm:p-4 bg-yellow-100 text-yellow-800 rounded flex items-center gap-3 sm:gap-5">
              <p className="text-xs sm:text-sm flex-1">
                Seleccionaste un solo día. activa esta opcion si quieres medio dia de vacaciones.
              </p>
               <input
                type="checkbox"
                checked={halfDay}
                onChange={e => setHalfDay(e.target.checked)}
                className="w-5 h-5 cursor-pointer shrink-0"
              />
            </div>
        ) :null
      }


      <Button variant="outline" size="sm" onClick={clearSelection} className="w-full">
        Limpiar
      </Button>
    </div>
  )
}
