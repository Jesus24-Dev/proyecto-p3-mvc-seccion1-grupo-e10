import { Router, raw } from "express";
import { UploadController } from "./upload.controller.js";
import { UploadService } from "./upload.service.js";
import { requireAdmin } from "../Auth/auth.middleware.js";

const router = Router();

const service = new UploadService();
const controller = new UploadController(service);

// Sirve las imágenes del blob privado. Pública a propósito (<img> no envía
// Bearer); el sufijo aleatorio del pathname evita que se pueda adivinar.
router.get("/images/*path", controller.getImage);

// Sube una imagen (una por petición) y devuelve la ruta /uploads/images/<pathname>.
// El archivo viaja como cuerpo binario crudo; `express.raw` lo entrega como
// Buffer. Se limita a 16 MB; si se excede, el manejador global responde 400 en JSON.
router.post(
  "/images",
  requireAdmin,
  raw({ type: () => true, limit: "16mb" }),
  controller.uploadImage,
);

export const UploadRoutes = router;
