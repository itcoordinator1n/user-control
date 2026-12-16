"use client";

/**
 * Rutas de la pantalla de Roles. En `lg+` el detalle vive en el panel derecho
 * (`?id=`), en móvil es una ruta propia. `esEscritorio`/`useMediaQuery` se
 * comparten con Usuarios para no duplicar la detección.
 */
export { esEscritorio, useMediaQuery } from "../../usuarios/_lib/navegacion";

export const RUTA_ROLES = "/page/admin/roles";

export const rutas = {
  lista: RUTA_ROLES,
  nuevo: `${RUTA_ROLES}/nuevo`,
  detalle: (id: number, tab?: string) => `${RUTA_ROLES}/${id}${tab && tab !== "permisos" ? `?tab=${tab}` : ""}`,
};
