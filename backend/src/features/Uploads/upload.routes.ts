import { Router, raw } from "express";
import { UploadController } from "./upload.controller.js";
import { UploadService } from "./upload.service.js";
import { requireAdmin } from "../Auth/auth.middleware.js";

const router = Router();

const service = new UploadService();
const controller = new UploadController(service);

// Sube una imagen (una por petición) y devuelve su URL pública de Vercel Blob.
// El archivo viaja como cuerpo binario crudo; `express.raw` lo entrega como
// Buffer. Se limita a 16 MB; si se excede, el manejador global responde 400 en JSON.
router.post(
  "/images",
  requireAdmin,
  raw({ type: () => true, limit: "16mb" }),
  controller.uploadImage,
);

export const UploadRoutes = router;
