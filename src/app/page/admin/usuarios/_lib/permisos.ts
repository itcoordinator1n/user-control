"use client";

/**
 * Permisos de acción de la pantalla de Usuarios (contrato §5):
 * crear USER:CREATE · editar USER:UPDATE · credenciales USER:MANAGE_CREDENTIALS ·
 * activar/desactivar USER:DELETE. `dashboard:all:view` habilita todo.
 */
import { useSession } from "next-auth/react";
import { hasPerm } from "@/lib/auth";
import type { CustomAuthUser } from "@/types/next-auth.d";

export interface PermisosUsuarios {
  crear: boolean;
  editar: boolean;
  credenciales: boolean;
  estado: boolean;
}

export function usePermisosUsuarios(): PermisosUsuarios {
  const { data } = useSession();
  const user = data?.user as CustomAuthUser | undefined;
  const puede = (perm: string) =>
    hasPerm(user, "admin", "dashboard:all:view") || hasPerm(user, "admin", perm);
  return {
    crear: puede("USER:CREATE"),
    editar: puede("USER:UPDATE"),
    credenciales: puede("USER:MANAGE_CREDENTIALS"),
    estado: puede("USER:DELETE"),
  };
}
