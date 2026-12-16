"use client";

/**
 * Permisos de acción de la pantalla de Roles (contrato §5):
 * ver ROLE:VIEW ∨ ADMIN:USERS · crear ROLE:CREATE · editar ROLE:UPDATE ·
 * borrar ROLE:DELETE · usuarios ROLE:ASSIGN. `dashboard:all:view` habilita todo.
 */
import { useSession } from "next-auth/react";
import { hasPerm } from "@/lib/auth";
import type { CustomAuthUser } from "@/types/next-auth.d";

export interface PermisosRoles {
  ver: boolean;
  crear: boolean;
  editar: boolean;
  eliminar: boolean;
  asignar: boolean;
}

export function usePermisosRoles(): PermisosRoles {
  const { data } = useSession();
  const user = data?.user as CustomAuthUser | undefined;
  const puede = (perm: string) =>
    hasPerm(user, "admin", "dashboard:all:view") || hasPerm(user, "admin", perm);
  return {
    ver: puede("ROLE:VIEW") || puede("ADMIN:USERS"),
    crear: puede("ROLE:CREATE"),
    editar: puede("ROLE:UPDATE"),
    eliminar: puede("ROLE:DELETE"),
    asignar: puede("ROLE:ASSIGN"),
  };
}
