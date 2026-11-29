import { get, put } from "@vercel/blob";

export type PackageImage = {
  stream: ReadableStream<Uint8Array>;
  contentType: string;
  size: number;
};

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
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

// Detecta el tipo real por los primeros bytes (no confía en el Content-Type).
function detectImageType(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    return "image/jpeg";
  if (
    buf.length >= 8 &&
    buf.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    )
  )
    return "image/png";
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  )
    return "image/webp";
  return null;
}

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
   * Sube una imagen a Vercel Blob y devuelve la ruta `/uploads/images/<pathname>` con la que el backend la sirve. Guarda las fotos
   * bajo el prefijo "packages/" con un sufijo aleatorio para evitar colisiones.
   */
  async uploadPackageImage(
    file: Buffer,
    contentType: string,
    filename: string,
  ): Promise<string> {
    if (!file || file.length === 0) {
      throw new UploadServiceError(
        "No se recibió ninguna imagen para subir.",
        400,
      );
    }
    if (file.length > MAX_BYTES) {
      throw new UploadServiceError(
        "La imagen supera el tamaño máximo permitido (16 MB).",
        400,
      );
    }
    const normalizedType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
    const detectedType = detectImageType(file);
    if (
      !ALLOWED_TYPES.has(normalizedType) ||
      !detectedType ||
      detectedType !== normalizedType
    ) {
      throw new UploadServiceError(
        "Formato de imagen no admitido. Sube un archivo JPG, PNG o WEBP válido.",
        400,
      );
    }
    if (!process.env.BLOB_READ_WRITE_TOKEN?.trim()) {
      throw new UploadServiceError(
        "El almacenamiento de imágenes no está disponible por ahora. Intenta más tarde.",
        503,
      );
    }

    try {
      const blob = await put(`packages/${sanitizeFilename(filename)}`, file, {
        access: "private",
        contentType: normalizedType,
        addRandomSuffix: true,
      });
      // La tienda es privada: la URL del blob no se puede abrir directamente.
      // Se devuelve una ruta propia que el backend sirve leyendo el blob.
      return `/uploads/images/${blob.pathname}`;
    } catch (error) {
      console.error("[uploads] Error subiendo a Vercel Blob:", error);
      throw new UploadServiceError(
        "No se pudo subir la imagen al almacenamiento. Intenta de nuevo.",
        502,
      );
    }
  }

  /**
   * Lee una imagen del blob privado. Devuelve null si el pathname no es válido
   * (no empieza por "packages/", contiene ".." o caracteres de control) o si
   * el blob no existe.
   */
  async getPackageImage(
    pathname: string,
  ): Promise<PackageImage | null> {
    if (
      !pathname.startsWith("packages/") ||
      pathname.split("/").includes("..") ||
      pathname.includes("\\") ||
      // eslint-disable-next-line no-control-regex
      /[\u0000-\u001f\u007f]/.test(pathname)
    ) {
      return null;
    }
    try {
      const result = await get(pathname, { access: "private" });
      if (!result || result.statusCode !== 200) return null;
      return {
        stream: result.stream,
        contentType: result.blob.contentType,
        size: result.blob.size,
      };
    } catch (error) {
      console.error("[uploads] Error leyendo de Vercel Blob:", error);
      return null;
    }
  }
}
