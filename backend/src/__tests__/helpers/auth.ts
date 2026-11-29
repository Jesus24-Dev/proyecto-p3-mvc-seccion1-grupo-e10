import jwt from "jsonwebtoken";

/** Secreto JWT de las pruebas. Importar este módulo lo deja en process.env. */
export const TEST_JWT_SECRET = "test-secret";
process.env.JWT_SECRET = TEST_JWT_SECRET;

type TokenOptions = { role?: string; id?: string; email?: string };

/** Firma un JWT válido para requireAuth/requireAdmin (por defecto ADMIN). */
export function signToken({ role = "ADMIN", id = "u1", email = "a@b.c" }: TokenOptions = {}) {
  return jwt.sign({ sub: id, email, role }, TEST_JWT_SECRET);
}

/** Cabecera `Authorization: Bearer ...` lista para `.set(...)` de supertest. */
export function authHeader(options: TokenOptions = {}) {
  return { Authorization: `Bearer ${signToken(options)}` };
}
