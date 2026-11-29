import type { Request, Response, NextFunction } from "express";

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/**
 * Para router.param: un id con caracteres de control (p. ej. NUL, que
 * Postgres rechaza con un 500) nunca existe, así que responde 404 sin llegar
 * a la base de datos.
 */
export function rejectControlCharsParam(
  _req: Request,
  res: Response,
  next: NextFunction,
  value: string,
): void {
  if (CONTROL_CHARS.test(value)) {
    res.status(404).json({ status: "error", message: "Recurso no encontrado." });
    return;
  }
  next();
}
