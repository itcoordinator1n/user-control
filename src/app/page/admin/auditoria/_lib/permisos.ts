"use client";

/**
 * Permisos de la pantalla de Auditoría (contrato §4 y §5):
 * ver y exportar con AUDIT:ALL ∨ AUDIT:AREA; `dashboard:all:view` equivale a AUDIT:ALL.
 * Con solo AUDIT:AREA el backend no manda `ip`/`userAgent` y limita los módulos
 * a auth, users, requests, vacations y hr_admin: la interfaz oculta lo que no aplica.
 */
import { useSession } from "next-auth/react";
import { hasPerm } from "@/lib/auth";
import type { CustomAuthUser } from "@/types/next-auth.d";

export interface PermisosAuditoria {
  ver: boolean;
  /** AUDIT:ALL (o dashboard:all:view): todo el sistema, con IP y navegador. */
  todo: boolean;
  /** Solo AUDIT:AREA: eventos de su área, sin IP. */
  soloArea: boolean;
  exportar: boolean;
  verIp: boolean;
}

/** Módulos visibles con AUDIT:AREA (los demás ni se ofrecen como filtro). */
export const MODULOS_AREA = ["auth", "users", "requests", "vacations", "hr_admin"] as const;

export function usePermisosAuditoria(): PermisosAuditoria {
  const { data } = useSession();
  const user = data?.user as CustomAuthUser | undefined;
  const puede = (perm: string) => hasPerm(user, "admin", perm);
  const todo = puede("dashboard:all:view") || puede("AUDIT:ALL");
  const area = puede("AUDIT:AREA");
  return {
    ver: todo || area,
    todo,
    soloArea: !todo && area,
    exportar: todo || area,
    verIp: todo,
  };
}
