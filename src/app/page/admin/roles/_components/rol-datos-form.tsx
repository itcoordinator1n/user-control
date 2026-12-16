"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ListSkeleton, ResponsiveDialog, StickyToolbar } from "@/components/system";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import {
  ErrorRoles,
  useCatalogoPermisos,
  useCrearRol,
  useGuardarRol,
  type RolDetalle,
  type RolInput,
} from "../_lib/roles.api";

// ───────────────────────── Esquema ─────────────────────────

// Radix Select no admite "" como valor: "0" = sin plataforma
const SIN_PLATAFORMA = "0";

const esquema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(100, "Máximo 100 caracteres"),
  description: z.string().trim().max(255, "Máximo 255 caracteres"),
  areaId: z.string().min(1, "Elige el área dueña del rol"),
  platformId: z.string(),
});

type Valores = z.infer<typeof esquema>;

function valoresDesde(r?: RolDetalle): Valores {
  return {
    name: r?.name ?? "",
    description: r?.description ?? "",
    areaId: r?.area ? String(r.area.id) : "",
    platformId: r?.platform ? String(r.platform.id) : SIN_PLATAFORMA,
  };
}

function aInput(v: Valores): RolInput {
  return {
    name: v.name.trim(),
    description: v.description.trim(),
    areaId: Number(v.areaId),
    platformId: v.platformId === SIN_PLATAFORMA ? null : Number(v.platformId),
  };
}

// Campos del backend (contrato y alias legados) → campo del formulario
const MAPA_CAMPOS: Record<string, keyof Valores> = {
  name: "name", description: "description",
  areaId: "areaId", area: "areaId",
  platformId: "platformId", platform_id: "platformId",
};

// ───────────────────────── Componente ─────────────────────────

export interface RolDatosFormProps {
  modo: "alta" | "edicion";
  rol?: RolDetalle;
  /** Se llama solo si la operación fue bien, con el id del rol. */
  onExito: (id: number) => void;
  onCancelar: () => void;
  /** Dentro de `ResponsiveDialog`: pie al final del cuerpo en vez de `StickyToolbar`. */
  enDialogo?: boolean;
}

const CLASE_INPUT = "h-11 text-base md:h-9 md:text-sm";

/** Datos básicos del rol: nombre, descripción, área y plataforma. Los permisos se asignan en el detalle. */
export function RolDatosForm({ modo, rol, onExito, onCancelar, enDialogo = false }: RolDatosFormProps) {
  const { data: catalogo, isLoading: cargandoCatalogo, isError: errorCatalogo, refetch } = useCatalogoPermisos();
  const crear = useCrearRol();
  const guardar = useGuardarRol();
  const { toast } = useToast();
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);

  const form = useForm<Valores>({ resolver: zodResolver(esquema), defaultValues: valoresDesde(rol), mode: "onBlur" });
  const enviando = crear.isPending || guardar.isPending;
  const formId = `rol-form-${modo}`;

  const onSubmit = async (v: Valores) => {
    setErrorGeneral(null);
    const input = aInput(v);
    try {
      if (modo === "alta") {
        const id = await crear.mutateAsync(input);
        toast.success("Rol creado. Ahora asígnale permisos.");
        onExito(id);
      } else {
        await guardar.mutateAsync({ id: rol!.id, actual: rol!, datos: input });
        toast.success("Datos guardados");
        onExito(rol!.id);
      }
    } catch (e) {
      // 400 VALIDATION: `details.{campo}` → error en cada campo. 409 DUPLICATE_ROLE → nombre.
      let mapeado = false;
      if (e instanceof ErrorRoles) {
        for (const [campo, msg] of Object.entries(e.details ?? {})) {
          const destino = MAPA_CAMPOS[campo];
          if (destino) { form.setError(destino, { type: "server", message: String(msg) }); mapeado = true; }
        }
        if (e.code === "DUPLICATE_ROLE" && !form.getFieldState("name").error) {
          form.setError("name", { type: "server", message: "Ya existe un rol con ese nombre" });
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
      <Button type="submit" form={formId} size="touch" disabled={enviando || cargandoCatalogo} aria-busy={enviando}>
        {enviando && <Loader2 className="animate-spin" aria-hidden="true" />}
        {modo === "alta" ? "Crear rol" : "Guardar datos"}
      </Button>
    </>
  );

  if (cargandoCatalogo) return <ListSkeleton rows={4} />;
  if (errorCatalogo || !catalogo) {
    return (
      <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
        <p>No se pudieron cargar las áreas y plataformas. Sin ellas no se puede editar el rol.</p>
        <Button type="button" variant="outline" size="touch" onClick={() => void refetch()}>Reintentar</Button>
      </div>
    );
  }

  // Si el rol tiene un área que no está en el catálogo (o el catálogo no trajo áreas), se añade para no perderla
  const areas = rol?.area && !catalogo.areas.some((a) => a.id === rol.area!.id) ? [rol.area, ...catalogo.areas] : catalogo.areas;

  return (
    <>
      <Form {...form}>
        <form
          id={formId}
          onSubmit={form.handleSubmit(onSubmit)}
          noValidate
          className={cn("space-y-5", !enDialogo && "pb-24 md:pb-0")}
        >
          {errorGeneral && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorGeneral}</span>
            </div>
          )}

          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Nombre *</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="off" placeholder="Supervisor de planta" className={CLASE_INPUT} />
                </FormControl>
                <FormDescription>Único. Es lo que ven quienes asignan roles.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Descripción <span className="font-normal text-muted-foreground">(opcional)</span>
                </FormLabel>
                <FormControl>
                  <Textarea {...field} rows={2} placeholder="Para qué sirve este rol y a quién se le da" className="min-h-[5.5rem] text-base md:text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid gap-5 sm:grid-cols-2">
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
                      {areas.length === 0 && (
                        <div className="px-2 py-3 text-sm text-muted-foreground">No se pudieron cargar las áreas.</div>
                      )}
                      {areas.map((a) => (
                        <SelectItem key={a.id} value={String(a.id)} className="min-h-10">{a.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>Área dueña del rol; solo organiza, no limita permisos.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="platformId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Plataforma</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className={CLASE_INPUT}><SelectValue placeholder="Sin plataforma" /></SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value={SIN_PLATAFORMA} className="min-h-10">Sin plataforma</SelectItem>
                      {catalogo.platforms.map((p) => (
                        <SelectItem key={p.id} value={String(p.id)} className="min-h-10">
                          {p.name} <span className="text-muted-foreground">· {p.slug}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>En qué aplicación aplican sus permisos. Sin plataforma queda marcado para revisar.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {enDialogo && <div className="flex justify-end gap-2 pt-2">{pie}</div>}
        </form>
      </Form>

      {!enDialogo && <StickyToolbar>{pie}</StickyToolbar>}
    </>
  );
}

// ───────────────────────── Diálogo ─────────────────────────

export interface RolDatosDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  modo: "alta" | "edicion";
  rol?: RolDetalle;
  onExito?: (id: number) => void;
}

/** Drawer en móvil, diálogo en escritorio, con el formulario de datos básicos. */
export function RolDatosDialog({ open, onOpenChange, modo, rol, onExito }: RolDatosDialogProps) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={modo === "alta" ? "Nuevo rol" : `Editar datos de ${rol?.name ?? "rol"}`}
      description={modo === "alta" ? "Primero los datos básicos; los permisos se asignan después." : undefined}
    >
      {open && (
        <div className="pb-4">
          <RolDatosForm
            modo={modo}
            rol={rol}
            enDialogo
            onCancelar={() => onOpenChange(false)}
            onExito={(id) => { onOpenChange(false); onExito?.(id); }}
          />
        </div>
      )}
    </ResponsiveDialog>
  );
}
