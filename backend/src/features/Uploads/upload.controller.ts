import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import type { Request, Response } from "express";
import { UploadService, UploadServiceError } from "./upload.service.js";
import type { ErrorResponse } from "../../shared/error.responses.types.js";

type UploadResponse = { url: string };

export class UploadController {
  constructor(private uploadService: UploadService) {}

  // El cuerpo llega como Buffer (express.raw); el nombre viaja en ?filename.
  public uploadImage = async (
    req: Request,
    res: Response<UploadResponse | ErrorResponse>,
  ) => {
    try {
      const filename =
        typeof req.query.filename === "string" ? req.query.filename : "imagen";
      const contentType = req.headers["content-type"] ?? "";
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const url = await this.uploadService.uploadPackageImage(
        body,
        contentType,
        filename,
      );
      return res.status(201).json({ url });
    } catch (error) {
      if (error instanceof UploadServiceError) {
        return res
          .status(error.statusCode)
          .json({ status: "error", message: error.message });
      }
      return res.status(500).json({
        status: "error",
        message: "No se pudo subir la imagen. Intenta de nuevo.",
      });
    }
  };

  // Sirve una imagen del blob privado. Pública: <img> no puede enviar el
  // encabezado Authorization; el sufijo aleatorio del pathname es la protección.
  public getImage = async (req: Request, res: Response) => {
    const raw = (req.params as Record<string, string | string[]>).path;
    const pathname = Array.isArray(raw) ? raw.join("/") : (raw ?? "");
    const notFound = () =>
      res.status(404).json({ status: "error", message: "Imagen no encontrada." });

    const result = await this.uploadService.getPackageImage(pathname);
    if (!result) return notFound();

    res.setHeader("Content-Type", result.contentType);
    if (result.size) res.setHeader("Content-Length", String(result.size));
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.setHeader("X-Content-Type-Options", "nosniff");
    Readable.fromWeb(result.stream as WebReadableStream).on("error", () => {
      res.destroy();
    }).pipe(res);
  };
}
