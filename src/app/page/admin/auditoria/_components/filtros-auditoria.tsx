"use client";

import { forwardRef, useMemo, useState } from "react";
import { Bot, Check, ChevronDown, Cpu, UserRound, UserRoundX, X } from "lucide-react";
import { useDebounce } from "use-debounce";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ResponsiveDialog } from "@/components/system";
import { cn } from "@/lib/utils";
import { PARAMS_POR_DEFECTO as PARAMS_USUARIOS, useUsuarios } from "../../usuarios/_lib/usuarios.api";
import { hoyISO, nombrePropio } from "../../usuarios/_lib/formato";
import { AvatarUsuario } from "../../usuarios/_components/avatar-usuario";
import type { AccionCatalogo, AuditoriaParams, RangoFecha } from "../_lib/auditoria.api";
import { MODULOS_AREA, type PermisosAuditoria } from "../_lib/permisos";
import { MODULOS, etiquetaModulo } from "../_lib/formato";

// ───────────────────────── Chip ─────────────────────────

interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  activo: boolean;
  menu?: boolean;
}

// forwardRef: DropdownMenuTrigger / PopoverTrigger con `asChild` necesitan la ref del botón
const Chip = forwardRef<HTMLButtonElement, ChipProps>(function Chip({ activo, menu = false, className, children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors lg:h-8 lg:text-xs",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
        activo
          ? "border-primary bg-primary/10 text-primary"
          : "border-input bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        className,
      )}
    >
      {activo && !menu && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
      {children}
      {menu && <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />}
    </button>
  );
});

const FilaChips = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div role="group" aria-label={label} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
    {children}
  </div>
);

// ───────────────────────── Rango ─────────────────────────

const RANGOS: { value: RangoFecha; label: string }[] = [
  { value: "hoy", label: "Hoy" },
  { value: "ayer", label: "Ayer" },
  { value: "7d", label: "7 días" },
  { value: "30d", label: "30 días" },
  { value: "mes", label: "Este mes" },
  { value: "mes_anterior", label: "Mes anterior" },
];

function diaCorto(v: string | null): string {
  if (!v) return "…";
  const [, m, d] = v.split("-");
  return `${d}/${m}`;
}

function RangoPersonalizadoDialog({
  open, onOpenChange, params, onAplicar,
}: { open: boolean; onOpenChange: (v: boolean) => void; params: AuditoriaParams; onAplicar: (desde: string, hasta: string) => void }) {
  const hoy = hoyISO();
  const [desde, setDesde] = useState(params.desde ?? hoy);
  const [hasta, setHasta] = useState(params.hasta ?? hoy);
  const invalido = !desde || !hasta || desde > hasta;

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Rango de fechas"
      description="Días civiles en hora de Honduras."
      footer={
        <>
          <Button type="button" variant="outline" size="touch" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="button" size="touch" disabled={invalido} onClick={() => onAplicar(desde, hasta)}>Aplicar</Button>
        </>
      }
    >
      <div className="grid gap-4 pb-2 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="aud-desde">Desde</Label>
          <Input id="aud-desde" type="date" value={desde} max={hasta || hoy} onChange={(e) => setDesde(e.target.value)} className="h-11 md:h-10" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="aud-hasta">Hasta</Label>
          <Input id="aud-hasta" type="date" value={hasta} min={desde} max={hoy} onChange={(e) => setHasta(e.target.value)} className="h-11 md:h-10" />
        </div>
        {desde && hasta && desde > hasta && (
          <p role="alert" className="text-xs text-destructive sm:col-span-2">La fecha inicial no puede ser posterior a la final.</p>
        )}
      </div>
    </ResponsiveDialog>
  );
}

// ───────────────────────── Actor ─────────────────────────

const ACTORES_ESPECIALES = [
  { value: "sistema", label: "Sistema", icon: Cpu },
  { value: "api", label: "API", icon: Bot },
  { value: "anonimo", label: "Anónimo", icon: UserRoundX },
] as const;

function ActorChip({ actor, nombre, onChange }: { actor: string | null; nombre: string | null; onChange: (v: string | null) => void }) {
  const [abierto, setAbierto] = useState(false);
  const especial = ACTORES_ESPECIALES.find((a) => a.value === actor);
  const etiqueta = especial ? especial.label : actor ? nombre ?? `Usuario #${actor}` : "Actor";

  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverTrigger asChild>
        <Chip activo={actor != null} menu aria-label="Filtrar por actor" className="max-w-[14rem]">
          <span className="truncate">{etiqueta}</span>
        </Chip>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,22rem)] p-0">
        {/* El buscador solo monta (y pide usuarios) con el popover abierto */}
        {abierto && <BuscadorActor actor={actor} onElegir={(v) => { onChange(v); setAbierto(false); }} />}
      </PopoverContent>
    </Popover>
  );
}

function BuscadorActor({ actor, onElegir }: { actor: string | null; onElegir: (v: string | null) => void }) {
  const [texto, setTexto] = useState("");
  const [q] = useDebounce(texto.trim(), 250);
  // Mismo listado que la pantalla de Usuarios (activos e inactivos: un actor pudo ser dado de baja)
  const { data, isLoading, isError } = useUsuarios({ ...PARAMS_USUARIOS, q, status: "all", limit: 50 });
  const usuarios = data?.items ?? [];

  return (
    <Command shouldFilter={false} className="rounded-lg">
      <CommandInput value={texto} onValueChange={setTexto} placeholder="Nombre o usuario…" className="h-11 md:h-10" autoFocus />
      <CommandList className="max-h-[55dvh] md:max-h-80">
        <CommandGroup heading="Especiales">
          {ACTORES_ESPECIALES.map((a) => (
            <CommandItem key={a.value} value={a.value} onSelect={() => onElegir(a.value)} className="min-h-11 gap-3 md:min-h-10">
              <a.icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span className="flex-1">{a.label}</span>
              <Check className={cn("h-4 w-4", actor === a.value ? "opacity-100" : "opacity-0")} aria-hidden="true" />
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Usuarios">
          {isLoading ? (
            <div className="p-3 text-sm text-muted-foreground">Buscando…</div>
          ) : isError ? (
            // `GET /users` exige ADMIN:USERS: con solo AUDIT:AREA queda la búsqueda libre
            <div role="alert" className="p-3 text-sm text-muted-foreground">
              No se pudo listar usuarios. Usa el buscador de texto libre para filtrar por nombre.
            </div>
          ) : usuarios.length === 0 ? (
            <CommandEmpty>Nadie coincide.</CommandEmpty>
          ) : (
            usuarios.map((u) => {
              const valor = String(u.id);
              return (
                <CommandItem key={u.id} value={valor} onSelect={() => onElegir(valor)} className="min-h-11 gap-3 md:min-h-10">
                  <AvatarUsuario nombre={u.name} area={u.area?.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{nombrePropio(u.name)}</span>
                    <span className="block truncate text-xs text-muted-foreground">{[u.username, u.area?.name].filter(Boolean).join(" · ")}</span>
                  </span>
                  <Check className={cn("h-4 w-4 shrink-0", actor === valor ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                </CommandItem>
              );
            })
          )}
        </CommandGroup>
        {actor && (
          <>
            <CommandSeparator />
            <CommandGroup>
              <CommandItem value="__quitar" onSelect={() => onElegir(null)} className="min-h-11 gap-3 text-destructive md:min-h-10">
                <X className="h-4 w-4" aria-hidden="true" /> Quitar filtro de actor
              </CommandItem>
            </CommandGroup>
          </>
        )}
      </CommandList>
    </Command>
  );
}

// ───────────────────────── Filtros ─────────────────────────

export interface FiltrosAuditoriaProps {
  params: AuditoriaParams;
  onChange: (cambios: Partial<AuditoriaParams>) => void;
  acciones?: AccionCatalogo[];
  permisos: PermisosAuditoria;
  /** Nombre del actor seleccionado (resuelto desde los eventos cargados). */
  nombreActor?: string | null;
}

/**
 * Fila 1: rango (Hoy · Ayer · 7 días · 30 días · Este mes · Mes anterior · Rango…).
 * Fila 2: Actor ▾ · módulos (multi) · Acción ▾ · Solo denegados/errores · Ocultar marcajes,
 * más chips removibles de entidad/empleado cuando se llega desde una ficha.
 */
export function FiltrosAuditoria({ params, onChange, acciones = [], permisos, nombreActor }: FiltrosAuditoriaProps) {
  const [rangoAbierto, setRangoAbierto] = useState(false);

  // Con AUDIT:AREA solo se ofrecen los módulos que el backend devuelve
  const modulosVisibles = useMemo(
    () => (permisos.soloArea ? MODULOS.filter((m) => (MODULOS_AREA as readonly string[]).includes(m.value)) : MODULOS),
    [permisos.soloArea],
  );

  const accionesVisibles = useMemo(() => {
    const permitidas = acciones.filter((a) => modulosVisibles.some((m) => m.value === a.module));
    return params.modulos.length ? permitidas.filter((a) => params.modulos.includes(a.module)) : permitidas;
  }, [acciones, modulosVisibles, params.modulos]);

  const accionActiva = acciones.find((a) => a.action === params.accion);

  const alternarModulo = (m: string) => {
    const modulos = params.modulos.includes(m) ? params.modulos.filter((x) => x !== m) : [...params.modulos, m];
    // Si la acción elegida ya no pertenece a los módulos visibles, se suelta
    const accion = params.accion && modulos.length && !modulos.includes(accionActiva?.module ?? "") ? null : params.accion;
    onChange({ modulos, accion });
  };

  const gruposAccion = useMemo(() => {
    const porModulo = new Map<string, AccionCatalogo[]>();
    for (const a of accionesVisibles) porModulo.set(a.module, [...(porModulo.get(a.module) ?? []), a]);
    return [...porModulo.entries()];
  }, [accionesVisibles]);

  return (
    <div className="space-y-2">
      <FilaChips label="Período">
        {RANGOS.map((r) => {
          const activo = params.rango === r.value;
          return (
            <Chip key={r.value} activo={activo} aria-pressed={activo} onClick={() => onChange({ rango: r.value, desde: null, hasta: null })}>
              {r.label}
            </Chip>
          );
        })}
        <Chip activo={params.rango === "custom"} menu aria-label="Elegir rango de fechas" onClick={() => setRangoAbierto(true)}>
          {params.rango === "custom" ? `${diaCorto(params.desde)} – ${diaCorto(params.hasta)}` : "Rango…"}
        </Chip>
        {params.rango === "todo" && (
          <Chip activo aria-pressed onClick={() => onChange({ rango: "7d" })} title="Volver a 7 días">
            Todo el historial <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Chip>
        )}
      </FilaChips>

      <FilaChips label="Filtros">
        <ActorChip actor={params.actor} nombre={nombreActor ?? null} onChange={(actor) => onChange({ actor })} />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Chip
              activo={params.accion != null}
              menu
              aria-label="Filtrar por acción"
              disabled={acciones.length === 0}
              title={acciones.length === 0 ? "El catálogo de acciones llega con el backend nuevo" : undefined}
              className="max-w-[14rem]"
            >
              <span className="truncate">{accionActiva ? accionActiva.label : "Acción"}</span>
            </Chip>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-80 w-72 overflow-y-auto">
            <DropdownMenuRadioGroup value={params.accion ?? ""} onValueChange={(v) => onChange({ accion: v || null })}>
              <DropdownMenuRadioItem value="" className="min-h-10">Todas las acciones</DropdownMenuRadioItem>
              {gruposAccion.map(([modulo, lista]) => (
                <div key={modulo}>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">{etiquetaModulo(modulo)}</DropdownMenuLabel>
                  {lista.map((a) => (
                    <DropdownMenuRadioItem key={a.action} value={a.action} className="min-h-10">
                      <span className="truncate">{a.label}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </div>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <span className="hidden w-px self-stretch bg-border sm:block" aria-hidden="true" />

        {modulosVisibles.map((m) => {
          const activo = params.modulos.includes(m.value);
          return (
            <Chip key={m.value} activo={activo} aria-pressed={activo} onClick={() => alternarModulo(m.value)}>
              {m.label}
            </Chip>
          );
        })}

        <span className="hidden w-px self-stretch bg-border sm:block" aria-hidden="true" />

        <Chip
          activo={params.resultado === "denied"}
          aria-pressed={params.resultado === "denied"}
          onClick={() => onChange({ resultado: params.resultado === "denied" ? "all" : "denied" })}
        >
          Solo denegados/errores
        </Chip>
        <Chip activo={params.ruido} aria-pressed={params.ruido} onClick={() => onChange({ ruido: !params.ruido })}>
          Ocultar marcajes
        </Chip>

        {params.entidad && (
          <Chip activo aria-label="Quitar filtro de entidad" onClick={() => onChange({ entidad: null })}>
            {`${params.entidad.type} #${params.entidad.id}`} <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Chip>
        )}
        {params.sujeto != null && (
          <Chip activo aria-label="Quitar filtro de empleado" onClick={() => onChange({ sujeto: null })}>
            <UserRound className="h-3.5 w-3.5" aria-hidden="true" /> Empleado #{params.sujeto} <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Chip>
        )}
      </FilaChips>

      {rangoAbierto && (
        <RangoPersonalizadoDialog
          open={rangoAbierto}
          onOpenChange={setRangoAbierto}
          params={params}
          onAplicar={(desde, hasta) => { onChange({ rango: "custom", desde, hasta }); setRangoAbierto(false); }}
        />
      )}
    </div>
  );
}
