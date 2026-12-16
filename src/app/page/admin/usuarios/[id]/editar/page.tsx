"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ArrowLeft, ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/system";
import { useUsuario } from "../../_lib/usuarios.api";
import { usePermisosUsuarios } from "../../_lib/permisos";
import { rutas } from "../../_lib/navegacion";
import { nombrePropio } from "../../_lib/formato";
import { UsuarioForm } from "../../_components/usuario-form";

/** Edición a pantalla completa (móvil/tablet). En escritorio también sirve, aunque la lista la abre en diálogo. */
export default function EditarUsuarioPage() {
  const { id } = useParams<{ id: string }>();
  const idNum = Number(id);
  const router = useRouter();
  const { status } = useSession();
  const permisos = usePermisosUsuarios();
  const { data: usuario, isLoading, isError, error, refetch } = useUsuario(Number.isInteger(idNum) && idNum > 0 ? idNum : null);

  if (status === "loading" || (isLoading && !usuario)) return <ListSkeleton rows={6} />;
  if (!permisos.editar) {
    return (
      <EmptyState
        icon={ShieldOff}
        title="No tienes permiso para editar usuarios"
        description="Hace falta el permiso USER:UPDATE."
        action={<Button asChild variant="outline" size="touch"><Link href={rutas.lista}>Volver a usuarios</Link></Button>}
      />
    );
  }
  if (isError || !usuario) {
    return <ErrorState message={error instanceof Error ? error.message : "Usuario no encontrado"} onRetry={() => void refetch()} />;
  }

  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="touch" className="-ml-3">
        <Link href={rutas.detalle(usuario.id)}><ArrowLeft aria-hidden="true" /> {nombrePropio(usuario.name)}</Link>
      </Button>
      <header>
        <h2 className="text-xl font-semibold tracking-tight">Editar usuario</h2>
        <p className="text-sm text-muted-foreground">Actualiza la información y los accesos.</p>
      </header>
      <UsuarioForm
        modo="edicion"
        usuario={usuario}
        onCancelar={() => router.push(rutas.detalle(usuario.id))}
        onExito={() => router.replace(rutas.detalle(usuario.id))}
      />
    </div>
  );
}
