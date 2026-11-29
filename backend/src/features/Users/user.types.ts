/**
 * model users {
  id String @id @default(uuid())
  email String @unique
  password String
  role roles 
  
  customer_information customers_information?
  orders_by_user orders[]
}

enum roles {
  USER 
  ADMIN
  DISTRIBUTOR
}
 */

import { type users as PrismaUser, roles as PrismaRoles } from "../../generated/prisma/client";

export type UserEntity = Omit<PrismaUser, 'password'>

export interface UserResponse {
    id: string;
    email: string;
    role: PrismaRoles;
}

/** Usuario recién creado: incluye el token para armar el enlace de verificación. */
export interface CreatedUser {
    id: string;
    email: string;
    role: PrismaRoles;
    verification_token: string | null;
}


// Una sola lista de campos seguros para todas las respuestas de Users.
// Nunca incluir password, reset_*, magic_* ni verification_* aquí.
export const safeUserSelect = {
    id: true,
    email: true,
    role: true,
} as const;

// Solo POST /users: el admin necesita el token para compartir el enlace de verificación.
export const createdUserSelect = {
    ...safeUserSelect,
    verification_token: true,
} as const;
