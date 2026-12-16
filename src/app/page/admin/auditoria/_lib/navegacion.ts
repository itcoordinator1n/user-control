"use client";

/**
 * Rutas de la pantalla de Auditoría. En `lg+` el detalle vive en el panel
 * derecho (`?id=`), en móvil es una ruta propia. `esEscritorio`/`useMediaQuery`
 * se comparten con Usuarios para no duplicar la detección.
 */
export { esEscritorio, useMediaQuery } from "../../usuarios/_lib/navegacion";

export const RUTA_AUDITORIA = "/page/admin/auditoria";

export const rutas = {
  lista: RUTA_AUDITORIA,
  detalle: (id: string) => `${RUTA_AUDITORIA}/${encodeURIComponent(id)}`,
  /** Listado filtrado por la cronología de una entidad (`?entidad=tipo:id`). */
  entidad: (type: string, id: string | number) =>
    `${RUTA_AUDITORIA}?entidad=${encodeURIComponent(`${type}:${id}`)}&rango=todo`,
};

/** Ficha de la entidad auditada cuando existe pantalla propia (usuario o rol). */
export function hrefEntidad(type: string | null | undefined, id: string | number | null | undefined): string | null {
  if (id == null || id === "") return null;
  if (type === "usuario") return `/page/admin/usuarios/${id}`;
  if (type === "rol") return `/page/admin/roles/${id}`;
  return null;
}
