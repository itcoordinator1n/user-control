"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle, Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ListSkeleton, ResponsiveDialog, StickyToolbar } from "@/components/system";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import {
  ErrorUsuarios,
  useActualizarUsuario,
  useCatalogosUsuario,
  useCrearUsuario,
  type ResultadoCrear,
  type Usuario,
  type UsuarioInput,
} from "../_lib/usuarios.api";
import { hoyISO, nombrePropio } from "../_lib/formato";
import { BloqueCopiable } from "./credenciales";

// ───────────────────────── Esquema ─────────────────────────

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function crearEsquema(modo: "alta" | "edicion", idPropio?: number) {
  return z
    .object({
      employeeId: z.string().trim(),
      name: z.string().trim().min(1, "El nombre es obligatorio"),
      username: z.string().trim().min(1, "El usuario es obligatorio").regex(/^\S+$/, "Sin espacios"),
      phone: z.string().trim().regex(/^\d{8}$/, "Son 8 dígitos, sin el +504"),
      email: z.string().trim().refine((v) => v === "" || CORREO.test(v), "No tiene forma de correo"),
      areaId: z.string().min(1, "Elige un área"),
      position: z.string().trim().min(1, "El puesto es obligatorio"),
      bossId: z.string().min(1, "Elige al jefe inmediato"),
      hireDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha de contrato es obligatoria")
        .refine((v) => v <= hoyISO(), "No puede ser futura"),
      userTypeId: z.string().min(1, "Elige el tipo de usuario"),
      contractTypeId: z.string().min(1, "Elige la contratación"),
      active: z.boolean(),
      marksAttendance: z.boolean(),
      roleIds: z.array(z.number()).min(1, "Asigna al menos un rol"),
    })
    .superRefine((v, ctx) => {
      if (modo === "alta" && !/^\d+$/.test(v.employeeId)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["employeeId"], message: "El número de empleado es obligatorio (solo dígitos)" });
      }
      if (modo === "edicion" && idPropio != null && v.bossId === String(idPropio)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["bossId"], message: "No puede ser su propio jefe" });
      }
    });
}

type Valores = z.infer<ReturnType<typeof crearEsquema>>;

function valoresDesde(u?: Usuario): Valores {
  return {
    employeeId: u ? String(u.employeeId) : "",
    name: u?.name ?? "",
    username: u?.username ?? "",
    phone: u?.phone ?? "",
    email: u?.email ?? "",
    areaId: u?.area ? String(u.area.id) : "",
    position: u?.position ?? "",
    bossId: u?.boss ? String(u.boss.id) : "",
    hireDate: u?.hireDate ?? "",
    userTypeId: u?.userType ? String(u.userType.id) : "",
    // 1 = Permanente: lo que era todo el mundo antes de existir el catálogo
    contractTypeId: u?.contractType ? String(u.contractType.id) : "1",
    active: u?.active ?? true,
    marksAttendance: u?.marksAttendance ?? true,
    roleIds: u?.roles.map((r) => r.id) ?? [],
  };
}

function aInput(v: Valores, modo: "alta" | "edicion"): UsuarioInput {
  return {
    ...(modo === "alta" ? { employeeId: Number(v.employeeId) } : {}),
    name: v.name.trim(),
    username: v.username.trim(),
    email: v.email.trim(),
    phone: v.phone.trim(),
    position: v.position.trim(),
    areaId: Number(v.areaId),
    bossId: Number(v.bossId),
    hireDate: v.hireDate,
    userTypeId: Number(v.userTypeId),
    contractTypeId: Number(v.contractTypeId),
    active: v.active,
    marksAttendance: v.marksAttendance,
    roleIds: v.roleIds,
  };
}

// Campos del backend (contrato y alias legados) → campo del formulario
const MAPA_CAMPOS: Record<string, keyof Valores> = {
  employeeId: "employeeId", name: "name", username: "username", user: "username",
  email: "email", phone: "phone", position: "position", puesto: "position",
  areaId: "areaId", area: "areaId", bossId: "bossId", jefe: "bossId",
  hireDate: "hireDate", fechaContrato: "hireDate", userTypeId: "userTypeId", tipoUsuario: "userTypeId",
  contractTypeId: "contractTypeId", tipoContratacion: "contractTypeId", roleIds: "roleIds", roles: "roleIds",
};

// 409 del backend → campo que choca
const CAMPO_DUPLICADO: Record<string, keyof Valores> = {
  DUPLICATE_USERNAME: "username",
  DUPLICATE_EMPLOYEE: "employeeId",
  DUPLICATE_EMAIL: "email",
};

// ───────────────────────── Componente ─────────────────────────

export interface UsuarioFormProps {
  modo: "alta" | "edicion";
  usuario?: Usuario;
  /** Se llama solo si la operación fue bien (y tras cerrar el aviso de clave, si lo hubo), con el id del usuario. */
  onExito: (id: number | null) => void;
  onCancelar: () => void;
  /** Dentro de `ResponsiveDialog`: pie pegado al fondo del cuerpo en vez de `StickyToolbar`. */
  enDialogo?: boolean;
}

function Seccion({ titulo, descripcion, children }: { titulo: string; descripcion?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-3">
        <span className="block text-sm font-semibold">{titulo}</span>
        {descripcion && <span className="block text-xs text-muted-foreground">{descripcion}</span>}
      </legend>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

const CLASE_INPUT = "h-11 text-base md:h-9 md:text-sm";

export function UsuarioForm({ modo, usuario, onExito, onCancelar, enDialogo = false }: UsuarioFormProps) {
  const { data: catalogos, isLoading: cargandoCatalogos, isError: errorCatalogos, refetch } = useCatalogosUsuario();
  const crear = useCrearUsuario();
  const actualizar = useActualizarUsuario();
  const { toast } = useToast();
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [resultadoAlta, setResultadoAlta] = useState<ResultadoCrear | null>(null);
  const [jefeAbierto, setJefeAbierto] = useState(false);

  const esquema = useMemo(() => crearEsquema(modo, usuario?.id), [modo, usuario?.id]);
  const form = useForm<Valores>({ resolver: zodResolver(esquema), defaultValues: valoresDesde(usuario), mode: "onBlur" });

  // Si llega la ficha después (placeholder → dato real), refrescar valores sin pisar lo editado
  useEffect(() => {
    if (usuario && !form.formState.isDirty) form.reset(valoresDesde(usuario));
  }, [usuario?.id, usuario?.roles.length]);

  const enviando = crear.isPending || actualizar.isPending;
  const formId = `usuario-form-${modo}`;

  // Roles agrupados por plataforma (contrato) o área dueña (legado)
  const gruposRoles = useMemo(() => {
    const m = new Map<string, NonNullable<typeof catalogos>["roles"]>();
    for (const r of catalogos?.roles ?? []) {
      const k = r.platform ?? r.area ?? "General";
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b, "es"));
  }, [catalogos?.roles]);

  const contratacionSel = catalogos?.tiposContratacion.find((t) => String(t.id) === form.watch("contractTypeId"));
  const marca = form.watch("marksAttendance");
  const activo = form.watch("active");
  const jefeId = form.watch("bossId");
  const jefeSel = catalogos?.jefes.find((j) => String(j.id) === jefeId);

  const onSubmit = async (v: Valores) => {
    setErrorGeneral(null);
    const input = aInput(v, modo);
    try {
      if (modo === "alta") {
        const r = await crear.mutateAsync(input);
        if (r.temporaryPassword) {
          // No se pudo avisar por ningún canal: hay que entregar la clave en mano
          setResultadoAlta(r);
          return;
        }
        const vias = [r.whatsappSent ? "WhatsApp" : null, r.emailSent ? "correo" : null].filter(Boolean).join(" y ");
        toast.success(vias ? `Usuario creado. Credenciales enviadas por ${vias}.` : r.message);
        onExito(r.id);
      } else {
        await actualizar.mutateAsync({ id: usuario!.id, input });
        toast.success("Cambios guardados");
        onExito(usuario!.id);
      }
    } catch (e) {
      // 400 VALIDATION: `details.{campo}` → error en cada campo (llegan todos a la vez).
      // 409 DUPLICATE_*: al campo duplicado. Lo que no se pueda ubicar, al aviso general.
      let mapeado = false;
      if (e instanceof ErrorUsuarios) {
        for (const [campo, msg] of Object.entries(e.details ?? {})) {
          const destino = MAPA_CAMPOS[campo];
          if (destino) { form.setError(destino, { type: "server", message: String(msg) }); mapeado = true; }
        }
        const duplicado = e.code ? CAMPO_DUPLICADO[e.code] : undefined;
        if (duplicado && !form.getFieldState(duplicado).error) {
          form.setError(duplicado, { type: "server", message: "Ya está en uso" });
          mapeado = true;
        }
      }
      const mensaje = e instanceof Error ? e.message : "No se pudo guardar";
      if (!mapeado) setErrorGeneral(mensaje);
      toast.error(mapeado ? "Revisa los campos marcados" : mensaje);
    }
  };

  const pie = (
    <>
      <Button type="button" variant="outline" size="touch" disabled={enviando} onClick={onCancelar}>
        Cancelar
      </Button>
      <Button type="submit" form={formId} size="touch" disabled={enviando || cargandoCatalogos} aria-busy={enviando}>
        {enviando && <Loader2 className="animate-spin" aria-hidden="true" />}
        {modo === "alta" ? "Crear usuario" : "Guardar cambios"}
      </Button>
    </>
  );

  if (cargandoCatalogos) return <ListSkeleton rows={6} />;
  if (errorCatalogos || !catalogos) {
    return (
      <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
        <p>No se pudieron cargar los catálogos (áreas, roles, tipos). Sin ellos no se puede editar la ficha.</p>
        <Button type="button" variant="outline" size="touch" onClick={() => void refetch()}>Reintentar</Button>
      </div>
    );
  }

  return (
    <>
      <Form {...form}>
        <form
          id={formId}
          onSubmit={form.handleSubmit(onSubmit)}
          noValidate
          className={cn("space-y-8", !enDialogo && "pb-24 md:pb-0")}
        >
          {errorGeneral && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorGeneral}</span>
            </div>
          )}

          <Seccion titulo="Identidad">
            <FormField
              control={form.control}
              name="employeeId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>N.º de empleado{modo === "alta" && " *"}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="12345"
                      disabled={modo === "edicion"}
                      className={cn(CLASE_INPUT, "tabular-nums")}
                      onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ""))}
                    />
                  </FormControl>
                  <FormDescription>
                    {modo === "edicion"
                      ? "No se puede cambiar: de él dependen sus marcajes y solicitudes."
                      : "El que le asignó Recursos Humanos. Con él lo identifican el biométrico, las solicitudes y los roles."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre completo *</FormLabel>
                  <FormControl>
                    <Input {...field} autoComplete="off" placeholder="Ana Lucía Mejía Cruz" className={CLASE_INPUT} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="username"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Usuario *</FormLabel>
                  <FormControl>
                    <Input {...field} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="amejia" className={CLASE_INPUT} />
                  </FormControl>
                  <FormDescription>Con este nombre inicia sesión.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </Seccion>

          <Seccion titulo="Contacto" descripcion="Por aquí recibe su usuario, su contraseña y los enlaces de restablecimiento.">
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Teléfono *</FormLabel>
                  <FormControl>
                    <div className="flex items-center">
                      <span className="inline-flex h-11 items-center rounded-l-md border border-r-0 border-input bg-muted px-3 text-sm text-muted-foreground md:h-9">
                        +504
                      </span>
                      <Input
                        {...field}
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel-national"
                        maxLength={8}
                        placeholder="99887766"
                        className={cn(CLASE_INPUT, "rounded-l-none tabular-nums")}
                        onChange={(e) => field.onChange(e.target.value.replace(/\D/g, "").slice(0, 8))}
                      />
                    </div>
                  </FormControl>
                  <FormDescription>Ahí se le envían su usuario y su contraseña temporal por WhatsApp.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Correo <span className="font-normal text-muted-foreground">(opcional)</span>
                  </FormLabel>
                  <FormControl>
                    <Input {...field} type="email" inputMode="email" autoComplete="off" autoCapitalize="none" placeholder="Déjalo vacío si no tiene" className={CLASE_INPUT} />
                  </FormControl>
                  <FormDescription>
                    No todos tienen correo. Sin él, las credenciales y los enlaces de restablecimiento salen solo por WhatsApp.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </Seccion>

          <Seccion titulo="Organización" descripcion="Sin fecha de contrato y tipo no se calculan vacaciones; sin jefe, sus solicitudes no le llegan a nadie.">
            <FormField
              control={form.control}
              name="areaId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Área *</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className={CLASE_INPUT}><SelectValue placeholder="Seleccionar área" /></SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {catalogos.areas.map((a) => (
                        <SelectItem key={a.id} value={String(a.id)} className="min-h-10">{a.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="position"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Puesto *</FormLabel>
                  <FormControl>
                    <Input {...field} autoComplete="organization-title" placeholder="Analista de sistemas" className={CLASE_INPUT} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="bossId"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Jefe inmediato *</FormLabel>
                  <Popover open={jefeAbierto} onOpenChange={setJefeAbierto}>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          type="button"
                          variant="outline"
                          role="combobox"
                          aria-expanded={jefeAbierto}
                          className={cn("w-full justify-between font-normal", CLASE_INPUT, !field.value && "text-muted-foreground")}
                        >
                          <span className="truncate">
                            {jefeSel ? nombrePropio(jefeSel.name) : field.value ? `Empleado #${field.value}` : "Buscar por nombre…"}
                          </span>
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                      <Command filter={(valor, busqueda) => (valor.toLowerCase().includes(busqueda.toLowerCase()) ? 1 : 0)}>
                        <CommandInput placeholder="Nombre o área…" className="h-11 md:h-10" />
                        <CommandList>
                          <CommandEmpty>Nadie coincide.</CommandEmpty>
                          <CommandGroup>
                            {catalogos.jefes
                              .filter((j) => j.id !== usuario?.id)
                              .map((j) => (
                                <CommandItem
                                  key={j.id}
                                  value={`${j.name} ${j.area ?? ""}`}
                                  onSelect={() => { field.onChange(String(j.id)); setJefeAbierto(false); }}
                                  className="min-h-11 gap-2"
                                >
                                  <Check className={cn("h-4 w-4", String(j.id) === field.value ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                                  <span className="truncate">{nombrePropio(j.name)}</span>
                                  {j.area && <span className="ml-auto truncate text-xs text-muted-foreground">{j.area}</span>}
                                </CommandItem>
                              ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                  <FormDescription>A quién le llegan sus solicitudes de permiso y vacaciones.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="hireDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Fecha de contrato *</FormLabel>
                  <FormControl>
                    <Input {...field} type="date" max={hoyISO()} className={cn(CLASE_INPUT, "tabular-nums")} />
                  </FormControl>
                  <FormDescription>Desde esta fecha se devengan sus vacaciones.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="userTypeId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo de usuario *</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className={CLASE_INPUT}><SelectValue placeholder="Seleccionar tipo" /></SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {catalogos.tiposUsuario.map((t) => (
                        <SelectItem key={t.id} value={String(t.id)} className="min-h-10">{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>Define la escala de días de vacaciones por año de servicio.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="contractTypeId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contratación *</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className={CLASE_INPUT}><SelectValue placeholder="Seleccionar contratación" /></SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {catalogos.tiposContratacion.map((t) => (
                        <SelectItem key={t.id} value={String(t.id)} className="min-h-10">{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {/* Otro eje que el tipo de usuario: aquel dice CUÁNTOS días; este, SI corresponden */}
                  <FormDescription>
                    {!contratacionSel
                      ? "Permanente, temporal o practicante."
                      : contratacionSel.accrues
                        ? "Devenga vacaciones, marca asistencia y solicita permisos."
                        : "No devenga vacaciones ni ve esa sección. Marca asistencia y solicita permisos con normalidad."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </Seccion>

          <Seccion titulo="Acceso">
            <FormField
              control={form.control}
              name="roleIds"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Roles *</FormLabel>
                  {gruposRoles.length === 0 && (
                    <p className="text-sm text-muted-foreground">No hay roles disponibles.</p>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    {gruposRoles.map(([grupo, roles]) => (
                      <div key={grupo} className="overflow-hidden rounded-xl border">
                        <div className="border-b bg-muted/50 px-3 py-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          {grupo}
                        </div>
                        <ul className="divide-y">
                          {roles.map((r) => {
                            const marcado = field.value.includes(r.id);
                            const idCheck = `rol-${r.id}`;
                            return (
                              <li key={r.id}>
                                <label htmlFor={idCheck} className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-accent/60">
                                  <Checkbox
                                    id={idCheck}
                                    checked={marcado}
                                    onCheckedChange={(c) =>
                                      field.onChange(c === true ? [...field.value, r.id] : field.value.filter((x) => x !== r.id))
                                    }
                                    className="h-5 w-5"
                                  />
                                  <span className="min-w-0 flex-1">
                                    <span className="block text-sm">{r.name}</span>
                                    {r.description && <span className="block text-xs text-muted-foreground">{r.description}</span>}
                                  </span>
                                </label>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="active"
              render={({ field }) => (
                <FormItem className="flex min-h-11 items-center justify-between gap-4 space-y-0 rounded-xl border px-4 py-3">
                  <div className="space-y-0.5">
                    <FormLabel>Cuenta activa</FormLabel>
                    <FormDescription>{activo ? "Puede iniciar sesión." : "No puede iniciar sesión; sus roles se conservan."}</FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Cuenta activa" />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="marksAttendance"
              render={({ field }) => (
                <FormItem className="flex min-h-11 items-center justify-between gap-4 space-y-0 rounded-xl border px-4 py-3">
                  <div className="space-y-0.5">
                    <FormLabel>Control de asistencia</FormLabel>
                    {/* Quien no ficha salía como ausente y hundía el porcentaje de su área */}
                    <FormDescription>
                      {marca
                        ? "Marca en el biométrico; entra en los porcentajes de asistencia de su área."
                        : "No marca; queda fuera de los porcentajes de su área. Permisos y vacaciones no cambian."}
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Control de asistencia" />
                  </FormControl>
                </FormItem>
              )}
            />
          </Seccion>

          {enDialogo ? (
            <div className="sticky bottom-0 -mx-6 -mb-6 flex justify-end gap-2 border-t bg-background px-6 py-3">{pie}</div>
          ) : (
            <StickyToolbar>{pie}</StickyToolbar>
          )}
        </form>
      </Form>

      {/* Alta sin canal de aviso: la clave se muestra una sola vez */}
      <ResponsiveDialog
        open={resultadoAlta !== null}
        onOpenChange={(v) => { if (!v) { const r = resultadoAlta; setResultadoAlta(null); onExito(r?.id ?? null); } }}
        title="Usuario creado"
        description="No se pudo notificar por WhatsApp ni por correo. Anota la contraseña ahora: no se vuelve a mostrar."
        size="sm"
        footer={
          <Button type="button" size="touch" className="w-full sm:w-auto" onClick={() => { const r = resultadoAlta; setResultadoAlta(null); onExito(r?.id ?? null); }}>
            Listo
          </Button>
        }
      >
        {resultadoAlta && (
          <div className="space-y-3 pb-2">
            <BloqueCopiable
              lineas={[`Usuario: ${form.getValues("username")}`, `Contraseña: ${resultadoAlta.temporaryPassword}`]}
              textoCopiar={`Usuario: ${form.getValues("username")}\nContraseña: ${resultadoAlta.temporaryPassword}`}
              etiqueta="Copiar usuario y contraseña"
            />
            <p className="text-xs text-muted-foreground">La persona deberá cambiarla al entrar.</p>
          </div>
        )}
      </ResponsiveDialog>
    </>
  );
}

// ───────────────────────── Variante en diálogo (escritorio) ─────────────────────────

export interface UsuarioFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  modo: "alta" | "edicion";
  usuario?: Usuario;
  onExito: (id: number | null) => void;
}

/** `ResponsiveDialog size="lg"` con el formulario. Solo se cierra desde Cancelar o tras éxito. */
export function UsuarioFormDialog({ open, onOpenChange, modo, usuario, onExito }: UsuarioFormDialogProps) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={modo === "alta" ? "Nuevo usuario" : `Editar a ${usuario ? nombrePropio(usuario.name) : "usuario"}`}
      description={modo === "alta" ? "Completa la ficha para crear la cuenta." : "Actualiza la información y los accesos."}
    >
      {open && (
        <UsuarioForm
          modo={modo}
          usuario={usuario}
          enDialogo
          onCancelar={() => onOpenChange(false)}
          onExito={(id) => { onOpenChange(false); onExito(id); }}
        />
      )}
    </ResponsiveDialog>
  );
}
