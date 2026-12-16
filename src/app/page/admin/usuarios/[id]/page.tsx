"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { ErrorState } from "@/components/system";
import { usePermisosUsuarios } from "../_lib/permisos";
import { esEscritorio, rutas } from "../_lib/navegacion";
import { UsuarioDetalle } from "../_components/usuario-detalle";

/** Ficha a pantalla completa (móvil y tablet). En escritorio la ficha vive en el split view. */
export default function UsuarioPage() {
  const { id } = useParams<{ id: string }>();
  const idNum = Number(id);
  const router = useRouter();
  const permisos = usePermisosUsuarios();

  useEffect(() => {
    if (Number.isInteger(idNum) && idNum > 0 && esEscritorio()) {
      router.replace(`${rutas.lista}?id=${idNum}`);
    }
  }, [idNum]);

  if (!Number.isInteger(idNum) || idNum <= 0) {
    return <ErrorState message="Usuario no válido" onRetry={() => router.push(rutas.lista)} />;
  }

  return <UsuarioDetalle id={idNum} permisos={permisos} onEditar={(u) => router.push(rutas.editar(u.id))} />;
}
