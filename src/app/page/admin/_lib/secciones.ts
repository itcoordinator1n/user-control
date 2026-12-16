import { hasPerm } from "@/lib/auth";
import type { CustomAuthUser } from "@/types/next-auth.d";

// Secciones del módulo Sistema y el permiso que habilita cada una
// (contrato: docs/sistema-rediseno-contrato.md §5). Compartido por layout, page y middleware.
export type SeccionSistema = {
  id: "usuarios" | "roles" | "auditoria";
  label: string;
  href: string;
  anyOf: string[];
};

export const SECCIONES_SISTEMA: SeccionSistema[] = [
  { id: "usuarios", label: "Usuarios", href: "/page/admin/usuarios", anyOf: ["ADMIN:USERS", "dashboard:all:view"] },
  { id: "roles", label: "Roles", href: "/page/admin/roles", anyOf: ["ROLE:VIEW", "ADMIN:USERS"] },
  { id: "auditoria", label: "Auditoría", href: "/page/admin/auditoria", anyOf: ["AUDIT:ALL", "AUDIT:AREA"] },
];

/** Lista única para middleware y sidebar: quien tenga cualquiera entra a /page/admin. */
export const PERMISOS_SISTEMA = [
  "ADMIN:USERS",
  "dashboard:all:view",
  "ROLE:VIEW",
  "AUDIT:ALL",
  "AUDIT:AREA",
];

// Tipo estructural: la sesión tipa `user` distinto según el módulo de aumento,
// pero `hasPerm` solo necesita estos dos campos.
type UsuarioConPermisos = Pick<CustomAuthUser, "permissions" | "platformPermissions">;

export function seccionesPermitidas(user: Partial<UsuarioConPermisos> | null | undefined): SeccionSistema[] {
  if (!user) return [];
  return SECCIONES_SISTEMA.filter((s) => s.anyOf.some((p) => hasPerm(user as CustomAuthUser, "admin", p)));
}
