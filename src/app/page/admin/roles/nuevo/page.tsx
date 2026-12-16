"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ArrowLeft, ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ListSkeleton } from "@/components/system";
import { usePermisosRoles } from "../_lib/permisos";
import { rutas } from "../_lib/navegacion";
import { RolDatosForm } from "../_components/rol-datos-form";

/** Alta a pantalla completa (móvil/tablet). En escritorio se abre como diálogo desde la lista. */
export default function NuevoRolPage() {
  const router = useRouter();
  const { status } = useSession();
  const permisos = usePermisosRoles();

  if (status === "loading") return <ListSkeleton rows={4} />;
  if (!permisos.crear) {
    return (
      <EmptyState
        icon={ShieldOff}
        title="No tienes permiso para crear roles"
        description="Hace falta el permiso ROLE:CREATE."
        action={<Button asChild variant="outline" size="touch"><Link href={rutas.lista}>Volver a roles</Link></Button>}
      />
    );
  }

  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="touch" className="-ml-3">
        <Link href={rutas.lista}><ArrowLeft aria-hidden="true" /> Roles</Link>
      </Button>
      <header>
        <h2 className="text-xl font-semibold tracking-tight">Nuevo rol</h2>
        <p className="text-sm text-muted-foreground">Datos básicos; al crearlo pasas a asignarle permisos y usuarios.</p>
      </header>
      <RolDatosForm
        modo="alta"
        onCancelar={() => router.push(rutas.lista)}
        // El detalle redirige al split view en escritorio
        onExito={(id) => router.replace(rutas.detalle(id))}
      />
    </div>
  );
}
