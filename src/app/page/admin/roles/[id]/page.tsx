"use client";

import { Suspense, useEffect } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ErrorState, ListSkeleton } from "@/components/system";
import { usePermisosRoles } from "../_lib/permisos";
import { esEscritorio, rutas } from "../_lib/navegacion";
import { RolDetalle } from "../_components/rol-detalle";

/** Detalle a pantalla completa (móvil y tablet). En escritorio vive en el split view. */
export default function RolPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <RolContenido />
    </Suspense>
  );
}

function RolContenido() {
  const { id } = useParams<{ id: string }>();
  const idNum = Number(id);
  const router = useRouter();
  const sp = useSearchParams();
  const permisos = usePermisosRoles();

  useEffect(() => {
    if (Number.isInteger(idNum) && idNum > 0 && esEscritorio()) {
      const tab = sp.get("tab");
      router.replace(`${rutas.lista}?id=${idNum}${tab ? `&tab=${tab}` : ""}`);
    }
  }, [idNum]);

  if (!Number.isInteger(idNum) || idNum <= 0) {
    return <ErrorState message="Rol no válido" onRetry={() => router.push(rutas.lista)} />;
  }

  return <RolDetalle id={idNum} permisos={permisos} onEliminado={() => router.replace(rutas.lista)} />;
}
