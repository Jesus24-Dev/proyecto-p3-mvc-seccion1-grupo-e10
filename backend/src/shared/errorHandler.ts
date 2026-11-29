import type { ErrorRequestHandler, RequestHandler } from "express";
import type { ErrorResponse } from "./error.responses.types.js";

/** 404 en JSON para rutas que no existen. */
export const notFoundHandler: RequestHandler = (_req, res) => {
  const body: ErrorResponse = {
    status: "error",
    message: "Ruta no encontrada.",
  };
  res.status(404).json(body);
};

/**
 * Manejador global de errores. Nunca expone el stack ni el mensaje interno:
 * el detalle solo se registra en el servidor.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);

  const type = (err as { type?: string } | null)?.type;
  let status = 500;
  let message = "Ocurrió un error inesperado. Intenta de nuevo más tarde.";

  if (type === "entity.parse.failed") {
    status = 400;
    message = "El cuerpo de la petición no es JSON válido.";
  } else if (type === "entity.too.large") {
    status = 400;
    message = "El archivo o cuerpo excede el tamaño máximo permitido.";
  } else if (err instanceof URIError) {
    // decodeURIComponent falló al leer un parámetro de la ruta.
    status = 400;
    message = "La URL contiene caracteres no válidos.";
  } else {
    console.error("[error]", err);
  }

  const body: ErrorResponse = { status: "error", message };
  return res.status(status).json(body);
};
