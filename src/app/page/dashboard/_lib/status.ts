export type NormalizedStatus = "approved" | "pending" | "rejected";

/**
 * Lleva el estado de una solicitud a un valor canónico. El backend lo manda en
 * español ("Aprobada") y datos viejos lo traen en inglés ("approved"); aquí se
 * aceptan ambos, sin distinguir mayúsculas. Lo que no se reconoce se trata como
 * pendiente para que ningún registro se pierda de los filtros.
 */
export function normalizeStatus(s: string | null | undefined): NormalizedStatus {
  const v = (s ?? "").toString().trim().toLowerCase();
  if (v === "approved" || v === "aprobada" || v === "aprobado") return "approved";
  if (v === "rejected" || v === "rechazada" || v === "rechazado") return "rejected";
  return "pending";
}
