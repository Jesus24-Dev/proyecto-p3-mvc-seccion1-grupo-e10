import { useEffect, useState } from "react";
import { Copy, ExternalLink, Link2Off } from "lucide-react";
import { toast } from "sonner";
import { ApiRequestError, ordersApi } from "@/api";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { Order } from "@/types";

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiRequestError ? error.message : fallback;
}

/**
 * Enlace público de un envío. Al abrirse genera (o reutiliza) el enlace;
 * "Revocar" lo desactiva y cualquier copia compartida deja de funcionar.
 */
export function ShareOrderDialog({
  order,
  onClose,
}: {
  order: Order | null;
  onClose: () => void;
}) {
  const orderId = order?.id ?? null;
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  useEffect(() => {
    if (!orderId) return;
    let cancelled = false;
    const run = async () => {
      setUrl(null);
      setError(null);
      try {
        const link = await ordersApi.share(orderId);
        if (!cancelled) setUrl(window.location.origin + link.url_path);
      } catch (caught: unknown) {
        if (!cancelled)
          setError(errorMessage(caught, "No se pudo generar el enlace."));
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  async function handleCopy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Enlace copiado al portapapeles.");
    } catch {
      toast.error("No se pudo copiar. Selecciona el enlace y cópialo a mano.");
    }
  }

  async function handleRevoke() {
    if (!orderId) return;
    setConfirmRevoke(false);
    try {
      await ordersApi.unshare(orderId);
      toast.success("Enlace revocado. Ya no se puede abrir.");
      onClose();
    } catch (caught: unknown) {
      toast.error(errorMessage(caught, "No se pudo revocar el enlace."));
    }
  }

  return (
    <>
      <Dialog open={Boolean(order)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Compartir envío</DialogTitle>
            <DialogDescription>
              Cualquiera con este enlace puede ver la ruta y el estado de los
              paquetes de "{order?.description}". No incluye datos personales
              ni montos.
            </DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {!error && !url && <Skeleton className="h-9 w-full" />}
          {url && (
            <div className="flex gap-2">
              <Input
                readOnly
                value={url}
                aria-label="Enlace público del envío"
                onFocus={(event) => event.currentTarget.select()}
              />
              <Button
                variant="outline"
                size="icon"
                aria-label="Copiar enlace"
                onClick={() => void handleCopy()}
              >
                <Copy aria-hidden="true" />
              </Button>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="ghost"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              disabled={!url}
              onClick={() => setConfirmRevoke(true)}
            >
              <Link2Off data-icon="inline-start" aria-hidden="true" />
              Revocar enlace
            </Button>
            <Button
              disabled={!url}
              nativeButton={false}
              render={
                <a href={url ?? "#"} target="_blank" rel="noopener noreferrer" />
              }
            >
              <ExternalLink data-icon="inline-start" aria-hidden="true" />
              Abrir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmRevoke} onOpenChange={setConfirmRevoke}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Revocar este enlace?</AlertDialogTitle>
            <AlertDialogDescription>
              Quien tenga el enlace dejará de poder ver el envío. Puedes
              generar uno nuevo cuando quieras.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => void handleRevoke()}
            >
              Revocar enlace
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
