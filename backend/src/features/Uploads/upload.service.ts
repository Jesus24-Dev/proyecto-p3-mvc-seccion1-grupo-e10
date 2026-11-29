import { put } from "@vercel/blob";

export class UploadServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "UploadServiceError";
  }
}

// Formatos de imagen admitidos para las fotos de paquetes.
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

// Tope de seguridad (el frontend ya reduce a ~1600px antes de subir).
const MAX_BYTES = 16 * 1024 * 1024;

// Deja solo un nombre de archivo seguro para la ruta del blob.
function sanitizeFilename(filename: string): string {
  const base = filename.split(/[\\/]/).pop() ?? "imagen";
  const clean = base
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean || "imagen";
}

export class UploadService {
  /**
   * Sube una imagen a Vercel Blob y devuelve su URL pública. Guarda las fotos
   * bajo el prefijo "packages/" con un sufijo aleatorio para evitar colisiones.
   */
  async uploadPackageImage(
    file: Buffer,
    contentType: string,
    filename: string,
  ): Promise<string> {
    if (!process.env.BLOB_READ_WRITE_TOKEN?.trim()) {
      throw new UploadServiceError(
        "El almacenamiento de imágenes no está configurado. Define BLOB_READ_WRITE_TOKEN.",
        500,
      );
    }
    if (!file || file.length === 0) {
      throw new UploadServiceError(
        "No se recibió ninguna imagen para subir.",
        400,
      );
    }
    if (file.length > MAX_BYTES) {
      throw new UploadServiceError(
        "La imagen supera el tamaño máximo permitido (16 MB).",
        413,
      );
    }
    const normalizedType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
    if (!ALLOWED_TYPES.has(normalizedType)) {
      throw new UploadServiceError(
        "Formato de imagen no admitido. Usa JPG, PNG, WEBP, GIF o AVIF.",
        415,
      );
    }

    try {
      const blob = await put(`packages/${sanitizeFilename(filename)}`, file, {
        access: "public",
        contentType: normalizedType,
        addRandomSuffix: true,
      });
      return blob.url;
    } catch (error) {
      console.error("[uploads] Error subiendo a Vercel Blob:", error);
      throw new UploadServiceError(
        "No se pudo subir la imagen al almacenamiento. Intenta de nuevo.",
        502,
      );
    }
  }
}
