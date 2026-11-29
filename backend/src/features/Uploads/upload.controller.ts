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
}
