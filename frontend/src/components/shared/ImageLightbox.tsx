import { useEffect } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

import { imageSrc } from "@/api";
import { Dialog, DialogPortal } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type ImageLightboxProps = {
  images: string[];
  /** Índice abierto, o null si está cerrado. */
  index: number | null;
  onIndexChange: (index: number | null) => void;
  /** Texto alternativo base, p. ej. "Paquete DRL-001". */
  label?: string;
};

const navButton =
  "absolute top-1/2 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white outline-none transition-colors hover:bg-white/20 focus-visible:ring-3 focus-visible:ring-white/60";

export function ImageLightbox({
  images,
  index,
  onIndexChange,
  label = "Foto",
}: ImageLightboxProps) {
  const open = index !== null && images.length > 0;
  const total = images.length;
  const current = index ?? 0;

  const go = (delta: number) =>
    onIndexChange((current + delta + total) % total);

  useEffect(() => {
    if (!open || total < 2) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onIndexChange((current - 1 + total) % total);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        onIndexChange((current + 1) % total);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, total, current, onIndexChange]);

  const url = images[current];

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onIndexChange(null)}>
      <DialogPortal>
        <DialogPrimitive.Backdrop className="fixed inset-0 isolate z-50 bg-black/90 duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Popup
          aria-label={`${label} ${current + 1} de ${total}`}
          className="fixed inset-0 z-50 flex flex-col text-white outline-none"
        >
          <DialogPrimitive.Title className="sr-only">
            {label} {current + 1} de {total}
          </DialogPrimitive.Title>
          <div className="flex items-center justify-between gap-3 p-3 sm:p-4">
            <span
              className="text-sm tabular-nums text-white/80"
              aria-live="polite"
            >
              {current + 1} de {total}
            </span>
            <div className="flex items-center gap-2">
              {url && (
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-white/70 outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-white/60"
                >
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  Abrir original
                </a>
              )}
              <DialogPrimitive.Close
                aria-label="Cerrar visor de fotos"
                className="flex size-9 items-center justify-center rounded-full bg-white/10 outline-none transition-colors hover:bg-white/20 focus-visible:ring-3 focus-visible:ring-white/60"
              >
                <X className="size-5" aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center px-14 sm:px-20">
            {url && (
              <img
                key={url}
                src={imageSrc(url)}
                alt={`${label} ${current + 1} de ${total}`}
                className="max-h-full max-w-full object-contain"
              />
            )}
            {total > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Foto anterior"
                  onClick={() => go(-1)}
                  className={cn(navButton, "left-2 sm:left-4")}
                >
                  <ChevronLeft className="size-6" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Foto siguiente"
                  onClick={() => go(1)}
                  className={cn(navButton, "right-2 sm:right-4")}
                >
                  <ChevronRight className="size-6" aria-hidden="true" />
                </button>
              </>
            )}
          </div>

          {total > 1 ? (
            <div className="flex justify-center gap-2 overflow-x-auto p-3 sm:p-4">
              {images.map((thumb, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Ver foto ${i + 1}`}
                  aria-current={i === current}
                  onClick={() => onIndexChange(i)}
                  className={cn(
                    "size-12 shrink-0 overflow-hidden rounded-md border-2 opacity-60 outline-none transition-opacity hover:opacity-100 focus-visible:ring-3 focus-visible:ring-white/60",
                    i === current
                      ? "border-white opacity-100"
                      : "border-transparent",
                  )}
                >
                  <img
                    src={imageSrc(thumb)}
                    alt=""
                    className="size-full object-cover"
                  />
                </button>
              ))}
            </div>
          ) : (
            <div className="h-3 sm:h-4" />
          )}
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  );
}
