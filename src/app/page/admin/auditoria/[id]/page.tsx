"use client";

import { Suspense, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { ErrorState, ListSkeleton } from "@/components/system";
import { esEscritorio, rutas } from "../_lib/navegacion";
import { EventoDetalle } from "../_components/evento-detalle";

/** Detalle a pantalla completa (móvil y tablet). En escritorio vive en el panel del listado (`?id=`). */
export default function EventoPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <EventoContenido />
    </Suspense>
  );
}

function EventoContenido() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const valido = typeof id === "string" && /^[\w-]+$/.test(id);

  useEffect(() => {
    if (valido && esEscritorio()) router.replace(`${rutas.lista}?id=${encodeURIComponent(id)}`);
  }, [id, valido]);

  if (!valido) {
    return <ErrorState message="Evento no válido" onRetry={() => router.push(rutas.lista)} />;
  }

  return <EventoDetalle id={id} />;
}
