"use client";

import { useEffect, useState } from "react";
import { Check, Copy, KeyRound, Link2, Loader2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/system";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import {
  useClaveTemporal,
  useResetEnlace,
  type ResultadoClaveTemporal,
  type ResultadoEnlace,
  type Usuario,
} from "../_lib/usuarios.api";
import { nombrePropio } from "../_lib/formato";

export type AccionCredencial = "elegir" | "enlace" | "temporal";

/** Sugerencia fácil de dictar: sin caracteres que se confundan al leerlos en voz alta. */
export function sugerirPassword(): string {
  const letras = "abcdefghjkmnpqrstuvwxyz"; // sin i, l, o
  const numeros = "23456789"; // sin 0 ni 1
  const al = (s: string) => s[Math.floor(Math.random() * s.length)];
  const base = Array.from({ length: 6 }, () => al(letras)).join("");
  return base[0].toUpperCase() + base.slice(1) + al(numeros) + al(numeros) + al(numeros);
}

async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

function BotonCopiar({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const [hecho, setHecho] = useState(false);
  const { toast } = useToast();
  return (
    <Button
      type="button"
      variant="outline"
      size="touch"
      aria-label={etiqueta}
      onClick={async () => {
        if (await copiar(texto)) {
          setHecho(true);
          toast.success("Copiado");
          window.setTimeout(() => setHecho(false), 1500);
        } else toast.error("No se pudo copiar");
      }}
    >
      {hecho ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      Copiar
    </Button>
  );
}

/** Bloque monoespaciado con botón Copiar: para pasar credenciales a mano. */
export function BloqueCopiable({ lineas, textoCopiar, etiqueta }: { lineas: string[]; textoCopiar: string; etiqueta: string }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border bg-muted/50 p-3">
      <pre className="min-w-0 flex-1 whitespace-pre-wrap break-all font-mono text-sm leading-6">{lineas.join("\n")}</pre>
      <BotonCopiar texto={textoCopiar} etiqueta={etiqueta} />
    </div>
  );
}

function Aviso({ children, tono = "warn" }: { children: React.ReactNode; tono?: "warn" | "info" }) {
  return (
    <p
      className={cn(
        "rounded-md border p-2.5 text-xs",
        tono === "warn"
          ? "border-amber-300/60 bg-amber-50 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
          : "border-sky-300/60 bg-sky-50 text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-200",
      )}
    >
      {children}
    </p>
  );
}

export interface CredencialesDialogProps {
  usuario: Usuario | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Paso inicial al abrir (desde el menú "Credenciales ▾"). */
  accion?: AccionCredencial;
}

/**
 * Enviar enlace de restablecimiento o asignar una clave temporal dictable.
 * El resultado nunca va a `alert`: queda en un bloque copiable dentro del diálogo.
 */
export function CredencialesDialog({ usuario, open, onOpenChange, accion = "elegir" }: CredencialesDialogProps) {
  const [paso, setPaso] = useState<AccionCredencial>(accion);
  const [password, setPassword] = useState("");
  const [resEnlace, setResEnlace] = useState<ResultadoEnlace | null>(null);
  const [resTemporal, setResTemporal] = useState<ResultadoClaveTemporal | null>(null);
  const enlace = useResetEnlace();
  const temporal = useClaveTemporal();
  const { toast } = useToast();

  // Al abrir, arrancar en el paso pedido y limpiar restos del uso anterior
  useEffect(() => {
    if (open) {
      setPaso(accion);
      setPassword("");
      setResEnlace(null);
      setResTemporal(null);
      enlace.reset();
      temporal.reset();
    }
  }, [open, accion]);

  if (!usuario) return null;
  const nombre = nombrePropio(usuario.name);
  const ocupado = enlace.isPending || temporal.isPending;
  const passOk = password.trim().length >= 8;

  const enviarEnlace = async () => {
    try {
      const r = await enlace.mutateAsync(usuario.id);
      setResEnlace(r);
      toast.success(r.whatsappSent || r.emailSent ? "Enlace enviado" : "Contraseña restablecida");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo enviar el enlace");
    }
  };

  const asignarTemporal = async () => {
    try {
      const r = await temporal.mutateAsync({ id: usuario.id, password: password.trim() });
      setResTemporal(r);
      toast.success("Contraseña temporal asignada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo asignar la contraseña");
    }
  };

  const titulo =
    paso === "enlace" ? "Enviar enlace de restablecimiento" : paso === "temporal" ? "Asignar clave temporal" : "Credenciales";

  const cerrar = () => onOpenChange(false);

  // ── Pie según paso ──
  let footer: React.ReactNode;
  if (paso === "elegir") {
    footer = (
      <Button type="button" variant="outline" size="touch" className="w-full sm:w-auto" onClick={cerrar}>
        Cerrar
      </Button>
    );
  } else if (paso === "enlace") {
    footer = resEnlace ? (
      <Button type="button" size="touch" className="w-full sm:w-auto" onClick={cerrar}>Listo</Button>
    ) : (
      <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" size="touch" disabled={ocupado} onClick={() => (accion === "elegir" ? setPaso("elegir") : cerrar())}>
          {accion === "elegir" ? "Atrás" : "Cancelar"}
        </Button>
        <Button type="button" size="touch" disabled={ocupado} aria-busy={enlace.isPending} onClick={enviarEnlace}>
          {enlace.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          Enviar enlace
        </Button>
      </div>
    );
  } else {
    footer = resTemporal ? (
      <Button type="button" size="touch" className="w-full sm:w-auto" onClick={cerrar}>Listo</Button>
    ) : (
      <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" size="touch" disabled={ocupado} onClick={() => (accion === "elegir" ? setPaso("elegir") : cerrar())}>
          {accion === "elegir" ? "Atrás" : "Cancelar"}
        </Button>
        <Button type="button" size="touch" disabled={!passOk || ocupado} aria-busy={temporal.isPending} onClick={asignarTemporal}>
          {temporal.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          Asignar
        </Button>
      </div>
    );
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(v) => { if (!ocupado) onOpenChange(v); }}
      title={titulo}
      description={paso === "elegir" ? `Para ${nombre} (${usuario.username})` : undefined}
      size="md"
      footer={footer}
    >
      {paso === "elegir" && (
        <div className="space-y-2 pb-2">
          <button
            type="button"
            onClick={() => setPaso("enlace")}
            className="flex min-h-14 w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Link2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium">Enviar enlace de restablecimiento</span>
              <span className="block text-xs text-muted-foreground">
                Le llega por WhatsApp (y por correo si tiene) para que elija su propia contraseña.
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setPaso("temporal")}
            className="flex min-h-14 w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium">Asignar clave temporal</span>
              <span className="block text-xs text-muted-foreground">
                La escribes tú y se la dictas en el momento. Al entrar deberá cambiarla.
              </span>
            </span>
          </button>
        </div>
      )}

      {paso === "enlace" && !resEnlace && (
        <div className="space-y-3 pb-2 text-sm">
          <p>
            Se le enviará a <strong>{nombre}</strong> por WhatsApp
            {usuario.phone ? <> (+504 {usuario.phone})</> : <> (sin teléfono registrado)</>}
            {usuario.email ? <> y por correo ({usuario.email})</> : <>; no tiene correo</>} un enlace para que elija su
            propia contraseña. Sirve una sola vez y vence a los 30 minutos.
          </p>
          <Aviso tono="info">
            Su contraseña actual deja de funcionar al instante y sus sesiones abiertas se cierran.
          </Aviso>
          {!usuario.phone && !usuario.email && (
            <Aviso>
              No tiene ningún canal registrado: el enlace se mostrará aquí para que se lo pases a mano.
            </Aviso>
          )}
        </div>
      )}

      {paso === "enlace" && resEnlace && (
        <div className="space-y-3 pb-2 text-sm" role="status">
          <p>{resEnlace.message}</p>
          <ul className="text-xs text-muted-foreground">
            <li>WhatsApp: {resEnlace.whatsappSent ? "enviado" : "no enviado"}</li>
            <li>Correo: {resEnlace.emailSent ? "enviado" : "no enviado"}</li>
          </ul>
          {resEnlace.link && (
            <>
              <Aviso>No llegó por ningún canal. Pásale este enlace; es de un solo uso y vence a los 30 minutos.</Aviso>
              <BloqueCopiable lineas={[resEnlace.link]} textoCopiar={resEnlace.link} etiqueta="Copiar enlace" />
            </>
          )}
        </div>
      )}

      {paso === "temporal" && !resTemporal && (
        <div className="space-y-3 pb-2">
          <p className="text-sm text-muted-foreground">
            La escribes tú y se la entregas directamente a {nombre}. Al entrar, el sistema le pedirá elegir una nueva.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="clave-temporal">Contraseña temporal</Label>
            <div className="flex gap-2">
              <Input
                id="clave-temporal"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-11 font-mono text-base md:h-9 md:text-sm"
                aria-invalid={password.length > 0 && !passOk}
                aria-describedby="clave-temporal-ayuda"
              />
              <Button type="button" variant="outline" size="touch" onClick={() => setPassword(sugerirPassword())}>
                <Wand2 aria-hidden="true" /> Sugerir
              </Button>
            </div>
            <p id="clave-temporal-ayuda" className={cn("text-xs", password && !passOk ? "text-destructive" : "text-muted-foreground")}>
              Al menos 8 caracteres. La sugerencia evita letras y números que se confunden al dictarlos (i, l, o, 0, 1).
            </p>
          </div>
          <Aviso>
            Si esta persona tiene un enlace de restablecimiento pendiente, se anula: de lo contrario, abrirlo después
            pisaría esta contraseña.
          </Aviso>
        </div>
      )}

      {paso === "temporal" && resTemporal && (
        <div className="space-y-3 pb-2 text-sm" role="status">
          <p>{resTemporal.message}</p>
          <BloqueCopiable
            lineas={[`Usuario: ${resTemporal.usuario || usuario.username}`, `Contraseña: ${resTemporal.password}`]}
            textoCopiar={`Usuario: ${resTemporal.usuario || usuario.username}\nContraseña: ${resTemporal.password}`}
            etiqueta="Copiar usuario y contraseña"
          />
          <p className="text-xs text-muted-foreground">
            {resTemporal.whatsappSent
              ? "Se le avisó por WhatsApp que su contraseña cambió (sin incluirla)."
              : "No se pudo avisar por WhatsApp."}
            {resTemporal.enlacesAnulados > 0 &&
              ` Se anularon ${resTemporal.enlacesAnulados} enlace(s) de restablecimiento pendientes.`}
          </p>
        </div>
      )}
    </ResponsiveDialog>
  );
}
