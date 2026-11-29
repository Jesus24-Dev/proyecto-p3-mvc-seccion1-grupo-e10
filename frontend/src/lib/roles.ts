import type { UserRole } from "../types";

export const roles: UserRole[] = [
  "USER",
  "ADMIN",
  "DISTRIBUTOR",
  "SUPERADMIN",
];

export function roleLabel(role: UserRole) {
  const labels: Record<UserRole, string> = {
    USER: "Cliente",
    ADMIN: "Administrador",
    DISTRIBUTOR: "Operador de sede",
    SUPERADMIN: "Superadministrador",
  };

  return labels[role];
}

/** Rol con el máximo nivel de permisos (papelera, borrado definitivo). */
export function isSuperAdmin(role: UserRole | undefined | null): boolean {
  return role === "SUPERADMIN";
}

/**
 * Administrador de red: ve y gestiona recursos globales (usuarios, agencias,
 * roles, configuración, auditoría). Los roles de subcuenta (p. ej. Distribuidor)
 * no acceden a esas secciones.
 */
export function isNetworkAdmin(role: UserRole | undefined | null): boolean {
  return role === "ADMIN" || role === "SUPERADMIN";
}
