"use client";

import { useSyncExternalStore } from "react";

/**
 * Rutas de la pantalla de Usuarios y detección de escritorio en el momento del clic.
 * El layout se decide con clases Tailwind; esto solo elige el DESTINO de la
 * navegación: en `lg+` la ficha vive en el panel derecho (`?id=`), en móvil es
 * una ruta propia.
 */
export const RUTA_USUARIOS = "/page/admin/usuarios";

export const rutas = {
  lista: RUTA_USUARIOS,
  nuevo: `${RUTA_USUARIOS}/nuevo`,
  detalle: (id: number) => `${RUTA_USUARIOS}/${id}`,
  editar: (id: number) => `${RUTA_USUARIOS}/${id}/editar`,
};

/** `true` si el viewport es `lg` (≥1024px) en este instante. SSR → false. */
export function esEscritorio(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
}

/** `true` cuando la media query se cumple; `false` en SSR y primer render (sin parpadeo de layout: solo decide componentes). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notificar) => {
      if (typeof window === "undefined") return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener("change", notificar);
      return () => mql.removeEventListener("change", notificar);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
