"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ArrowLeft, ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ListSkeleton } from "@/components/system";
import { usePermisosUsuarios } from "../_lib/permisos";
import { rutas } from "../_lib/navegacion";
import { UsuarioForm } from "../_components/usuario-form";

/** Alta a pantalla completa (móvil/tablet). En escritorio se abre como diálogo desde la lista. */
export default function NuevoUsuarioPage() {
  const router = useRouter();
  const { status } = useSession();
  const permisos = usePermisosUsuarios();

  if (status === "loading") return <ListSkeleton rows={6} />;
  if (!permisos.crear) {
    return (
      <EmptyState
        icon={ShieldOff}
        title="No tienes permiso para crear usuarios"
        description="Hace falta el permiso USER:CREATE."
        action={<Button asChild variant="outline" size="touch"><Link href={rutas.lista}>Volver a usuarios</Link></Button>}
      />
    );
  }

  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="touch" className="-ml-3">
        <Link href={rutas.lista}><ArrowLeft aria-hidden="true" /> Usuarios</Link>
      </Button>
      <header>
        <h2 className="text-xl font-semibold tracking-tight">Nuevo usuario</h2>
        <p className="text-sm text-muted-foreground">Completa la ficha para crear la cuenta.</p>
      </header>
      <UsuarioForm
        modo="alta"
        onCancelar={() => router.push(rutas.lista)}
        onExito={(id) => router.replace(id != null ? rutas.detalle(id) : rutas.lista)}
      />
    </div>
  );
}
