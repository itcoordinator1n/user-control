"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronDown,
  Clock,
  Copy,
  Fingerprint,
  History,
  KeyRound,
  Link2,
  Mail,
  Pencil,
  Phone,
  Power,
  ShieldCheck,
  UserCheck,
  UserRound,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ConfirmDestructive,
  EmptyState,
  ErrorState,
  GroupedList,
  GroupedListItem,
  StatusBadge,
  StickyToolbar,
} from "@/components/system";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import { useCambiarEstado, useCatalogosUsuario, useUsuario, type Usuario } from "../_lib/usuarios.api";
import type { PermisosUsuarios } from "../_lib/permisos";
import { rutas } from "../_lib/navegacion";
import { accesoRelativo, fechaLarga, mesAnio, nombrePropio, telefonoBonito } from "../_lib/formato";
import { AvatarUsuario } from "./avatar-usuario";
import { estadoUsuario } from "./fila-usuario";
import { CredencialesDialog, type AccionCredencial } from "./credenciales";

export interface UsuarioDetalleProps {
  id: number;
  permisos: PermisosUsuarios;
  /** `true` cuando vive en el panel derecho del split view (sin barra inferior ni botón atrás). */
  enPanel?: boolean;
  onEditar: (usuario: Usuario) => void;
  /** Navegar a otra ficha (jefe). En panel cambia `?id=`; en ruta no hace falta (usa href). */
  onVerUsuario?: (id: number) => void;
}

function CabeceraSkeleton() {
  return (
    <div className="flex items-center gap-4">
      <Skeleton className="h-16 w-16 rounded-full" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-3.5 w-1/3" />
      </div>
    </div>
  );
}

export function UsuarioDetalle({ id, permisos, enPanel = false, onEditar, onVerUsuario }: UsuarioDetalleProps) {
  const { data: u, isLoading, isError, error, refetch, isPlaceholderData } = useUsuario(id);
  const { data: catalogos } = useCatalogosUsuario();
  const cambiarEstado = useCambiarEstado();
  const { toast } = useToast();

  const [credOpen, setCredOpen] = useState(false);
  const [credAccion, setCredAccion] = useState<AccionCredencial>("elegir");
  const [confirmEstado, setConfirmEstado] = useState(false);

  const abrirCred = (a: AccionCredencial) => { setCredAccion(a); setCredOpen(true); };

  if (isLoading && !u) {
    return (
      <div className="space-y-6" aria-busy="true">
        <CabeceraSkeleton />
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
    );
  }
  if (isError || !u) {
    return <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => void refetch()} />;
  }

  const estado = estadoUsuario(u);
  const nombre = nombrePropio(u.name);
  const desde = mesAnio(u.hireDate);
  // El legado no manda el nombre del tipo: lo resolvemos con el catálogo
  const tipoUsuario = u.userType?.name || catalogos?.tiposUsuario.find((t) => t.id === u.userType?.id)?.name || "—";
  const contratacion = u.contractType?.name || catalogos?.tiposContratacion.find((t) => t.id === u.contractType?.id)?.name || "—";
  const devenga = u.contractType?.accrues ?? catalogos?.tiposContratacion.find((t) => t.id === u.contractType?.id)?.accrues ?? true;

  const copiarTelefono = async () => {
    if (!u.phone) return;
    try {
      await navigator.clipboard.writeText(u.phone);
      toast.success("Teléfono copiado");
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const alternarEstado = async () => {
    try {
      const msg = await cambiarEstado.mutateAsync({ usuario: u, active: !u.active });
      toast.success(msg);
      setConfirmEstado(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo cambiar el estado");
    }
  };

  const botonEstado = permisos.estado && (
    <Button
      type="button"
      variant={u.active ? "outline" : "default"}
      size="touch"
      onClick={() => setConfirmEstado(true)}
      className={cn(u.active && "text-destructive hover:text-destructive")}
    >
      <Power aria-hidden="true" />
      {u.active ? "Desactivar" : "Activar"}
    </Button>
  );

  const menuCredenciales = permisos.credenciales && (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="touch">
          <KeyRound aria-hidden="true" /> Credenciales <ChevronDown className="opacity-70" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuItem className="min-h-11 gap-3" onClick={() => abrirCred("enlace")}>
          <Link2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <span>
            <span className="block">Enviar enlace de restablecimiento</span>
            <span className="block text-xs text-muted-foreground">WhatsApp y correo · vence en 30 min</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11 gap-3" onClick={() => abrirCred("temporal")}>
          <KeyRound className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <span>
            <span className="block">Asignar clave temporal</span>
            <span className="block text-xs text-muted-foreground">La dictas tú; la cambia al entrar</span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const enlaceJefe = u.boss
    ? onVerUsuario
      ? { onClick: () => onVerUsuario(u.boss!.id) }
      : { href: rutas.detalle(u.boss.id) }
    : {};

  return (
    <div className={cn("space-y-6", !enPanel && "pb-24 md:pb-0", isPlaceholderData && "opacity-90")}>
      {!enPanel && (
        <Button asChild variant="ghost" size="touch" className="-ml-3 lg:hidden">
          <Link href={rutas.lista}>
            <ArrowLeft aria-hidden="true" /> Usuarios
          </Link>
        </Button>
      )}

      {/* Cabecera */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <AvatarUsuario nombre={u.name} area={u.area?.name} size="lg" />
          <div className="min-w-0">
            <h2 className="truncate text-xl font-semibold tracking-tight">{nombre}</h2>
            <p className="truncate text-sm text-muted-foreground">
              {u.username}
              {desde && <> · empleado desde {desde}</>}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <StatusBadge tone={estado.tone}>{estado.label}</StatusBadge>
              {u.area && <Badge variant="secondary" className="font-normal">{u.area.name}</Badge>}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {permisos.editar && (
            <Button type="button" size="touch" onClick={() => onEditar(u)}>
              <Pencil aria-hidden="true" /> Editar
            </Button>
          )}
          {/* En móvil estas dos van en la barra inferior */}
          <div className={cn("flex items-center gap-2", !enPanel && "hidden md:flex")}>
            {menuCredenciales}
            {botonEstado}
          </div>
        </div>
      </header>

      <GroupedList title="Contacto">
        <GroupedListItem
          icon={Phone}
          label="Teléfono"
          value={u.phone ? <span className="tabular-nums">+504 {telefonoBonito(u.phone)}</span> : "Sin teléfono"}
          trailing={
            u.phone ? (
              <Button type="button" variant="ghost" size="icon-touch" aria-label="Copiar teléfono" onClick={copiarTelefono}>
                <Copy aria-hidden="true" />
              </Button>
            ) : undefined
          }
        />
        <GroupedListItem icon={Mail} label="Correo" value={u.email ?? "Sin correo · los enlaces salen solo por WhatsApp"} />
      </GroupedList>

      <GroupedList title="Organización">
        <GroupedListItem icon={Building2} label="Área" value={u.area?.name ?? "—"} />
        <GroupedListItem icon={Briefcase} label="Puesto" value={u.position ?? "—"} />
        <GroupedListItem
          icon={Users}
          label="Jefe inmediato"
          value={u.boss ? nombrePropio(u.boss.name) : "Sin jefe · sus solicitudes no le llegan a nadie"}
          {...enlaceJefe}
        />
        <GroupedListItem icon={CalendarDays} label="Fecha de contrato" value={fechaLarga(u.hireDate)} />
        <GroupedListItem icon={UserRound} label="Tipo de usuario" value={tipoUsuario} />
        <GroupedListItem
          icon={Briefcase}
          label="Contratación"
          value={contratacion}
          trailing={!devenga ? <StatusBadge tone="warn">No devenga vacaciones</StatusBadge> : undefined}
        />
        {typeof u.subordinatesCount === "number" && (
          <GroupedListItem icon={Users} label="Personas a cargo" value={<span className="tabular-nums">{u.subordinatesCount}</span>} />
        )}
      </GroupedList>

      <GroupedList title="Acceso">
        <GroupedListItem
          icon={ShieldCheck}
          label="Roles"
          value={
            u.roles.length ? (
              <span className="flex flex-wrap gap-1 pt-1">
                {u.roles.map((r) => (
                  <Badge key={r.id} variant="outline" className="font-normal">
                    {r.name}
                    {(r.platform || r.area) && <span className="ml-1 text-muted-foreground">· {r.platform ?? r.area}</span>}
                  </Badge>
                ))}
              </span>
            ) : (
              "Sin roles"
            )
          }
        />
        <GroupedListItem icon={Clock} label="Último acceso" value={<span className="tabular-nums">{accesoRelativo(u.lastAccess)}</span>} />
        <GroupedListItem
          icon={Fingerprint}
          label="Control de asistencia"
          value={u.marksAttendance ? "Marca en el biométrico" : "No marca · fuera de los porcentajes de su área"}
        />
        <GroupedListItem
          icon={UserCheck}
          label="Cuenta"
          value={u.active ? "Activa" : "Inactiva · no puede iniciar sesión"}
          trailing={u.passwordPending ? <StatusBadge tone="warn">Clave pendiente</StatusBadge> : undefined}
        />
      </GroupedList>

      <GroupedList title="Actividad reciente">
        <li className="p-3">
          {/* fase 4: cronología de audit_event para esta entidad */}
          <EmptyState icon={History} title="Disponible con la auditoría nueva" className="border-0 py-8" />
        </li>
      </GroupedList>

      {!enPanel && (permisos.credenciales || permisos.estado) && (
        <StickyToolbar className="md:hidden">
          {permisos.credenciales && (
            <Button type="button" variant="outline" size="touch" onClick={() => abrirCred("elegir")}>
              <KeyRound aria-hidden="true" /> Credenciales
            </Button>
          )}
          {botonEstado}
        </StickyToolbar>
      )}

      <CredencialesDialog usuario={u} open={credOpen} onOpenChange={setCredOpen} accion={credAccion} />

      <ConfirmDestructive
        open={confirmEstado}
        onOpenChange={setConfirmEstado}
        title={u.active ? `¿Desactivar a ${nombre}?` : `¿Activar a ${nombre}?`}
        description={
          u.active
            ? "No podrá iniciar sesión y sus sesiones abiertas se cierran en menos de 15 minutos. Sus roles se conservan y puedes reactivarla cuando quieras."
            : "Volverá a poder iniciar sesión con sus roles actuales."
        }
        confirmLabel={u.active ? "Desactivar" : "Activar"}
        onConfirm={alternarEstado}
        loading={cambiarEstado.isPending}
      />
    </div>
  );
}
