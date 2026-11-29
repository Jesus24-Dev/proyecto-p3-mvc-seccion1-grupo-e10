import { ImageLightbox } from "@/components/shared/ImageLightbox";
import { useMemo, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, Copy, MapPin, Pencil, Plus } from "lucide-react";
import { agenciesApi, imageSrc, packagesApi } from "@/api";
import { PackageStatusPill } from "@/components/shared/pills";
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
import { StatusStepper } from "@/components/tracking/StatusStepper";
import { TrackingTimeline } from "@/components/tracking/TrackingTimeline";
import { RouteMap } from "@/components/tracking/RouteMap";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { usePageData, useMutationHandler } from "@/hooks/usePageData";
import { PACKAGE_STATUSES, packageStatusLabel } from "@/lib/format";
import type { PackageStatus } from "@/types";

export function PackageTrackingPage() {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const { trackingCode } = useParams();
  const runMutation = useMutationHandler();
  // Modo corrección: el historial es solo de anexar; una corrección es un
  // nuevo movimiento con la nota prefijada "Corrección: ".
  const [correction, setCorrection] = useState(false);
  const [confirmDelivered, setConfirmDelivered] = useState(false);

  const { data, isLoading, error, reload } = usePageData(() =>
    Promise.all([
      packagesApi.getByTracking(trackingCode ?? ""),
      agenciesApi.list(),
    ]),
  );
  const [tracking, agencies] = data ?? [null, []];

  const [dialogOpen, setDialogOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<{
    status: PackageStatus;
    agency_id: string;
    note: string;
  }>({ status: "IN_TRANSIT", agency_id: "", note: "" });

  const hasCoords = useMemo(
    () =>
      (tracking?.events ?? []).some((event) => event.agency?.latitude != null),
    [tracking],
  );

  async function copyCode() {
    if (!tracking) return;
    try {
      await navigator.clipboard.writeText(tracking.tracking_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // El portapapeles puede no estar disponible.
    }
  }

  function openDialog(asCorrection = false) {
    setCorrection(asCorrection);
    setForm({
      status: tracking?.status ?? "IN_TRANSIT",
      agency_id: "",
      note: "",
    });
    setFormError(null);
    setDialogOpen(true);
  }

  function submitCheckpoint(event: FormEvent) {
    event.preventDefault();
    // "Entregado" es terminal: confirmar antes de finalizar el paquete.
    if (form.status === "DELIVERED") {
      setConfirmDelivered(true);
      return;
    }
    void runCheckpoint();
  }

  async function runCheckpoint() {
    if (!tracking) return;
    if (correction && !form.note.trim()) {
      setFormError("Explica qué se corrige en la nota.");
      setConfirmDelivered(false);
      return;
    }
    setSaving(true);
    setFormError(null);
    const failure = await runMutation(async () => {
      await packagesApi.addEvent(tracking.id, {
        status: form.status,
        agency_id: form.agency_id || undefined,
        note: correction
          ? `Corrección: ${form.note.trim()}`
          : form.note.trim() || undefined,
      });
    });
    setSaving(false);
    if (failure) {
      setFormError(failure);
      return;
    }
    setConfirmDelivered(false);
    setDialogOpen(false);
    await reload();
  }

  if (isLoading) {
    return (
      <div className="grid gap-6">
        <Skeleton className="h-8 w-40 rounded-lg" />
        <div className="grid gap-2">
          <Skeleton className="h-7 w-72 rounded-lg" />
          <Skeleton className="h-4 w-56 rounded" />
        </div>
        <Skeleton className="h-20 rounded-xl" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !tracking) {
    return (
      <>
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link to="/admin/packages" />}
        >
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Volver a paquetes
        </Button>
        <Alert variant="destructive" className="mt-4">
          <AlertDescription>
            {error ?? "El paquete solicitado no existe."}
          </AlertDescription>
        </Alert>
      </>
    );
  }

  const contactName = tracking.contact
    ? `${tracking.contact.first_name} ${tracking.contact.last_name}`
    : "Sin contacto";

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        nativeButton={false}
        className="mb-4"
        render={<Link to="/admin/packages" />}
      >
        <ArrowLeft data-icon="inline-start" aria-hidden="true" />
        Volver a paquetes
      </Button>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1.5" data-tour="tracking-header">
          <div className="flex items-center gap-2">
            <code className="font-mono text-lg font-semibold tracking-tight">
              {tracking.tracking_code}
            </code>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Copiar código de rastreo"
              onClick={() => void copyCode()}
            >
              {copied ? (
                <Check className="text-emerald-700" aria-hidden="true" />
              ) : (
                <Copy aria-hidden="true" />
              )}
            </Button>
            <PackageStatusPill status={tracking.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            {tracking.description} · {contactName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => openDialog(true)} data-tour="tracking-correction">
            <Pencil data-icon="inline-start" aria-hidden="true" />
            Registrar corrección
          </Button>
          <Button onClick={() => openDialog(false)}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Registrar movimiento
          </Button>
        </div>
      </div>

      <Card className="mb-6">
        <CardContent className="overflow-x-auto py-5">
          <div className="min-w-[32rem]">
            <StatusStepper status={tracking.status} />
          </div>
        </CardContent>
      </Card>

      {tracking.image_urls.length > 0 && (
        <Card className="mb-6" data-tour="tracking-photos">
          <CardHeader>
            <CardTitle>Fotos del paquete</CardTitle>
            <CardDescription>
              Evidencia registrada del contenido o estado.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            {tracking.image_urls.map((url, index) => (
              <button
                key={index}
                type="button"
                onClick={() => setLightboxIndex(index)}
                aria-label={`Ampliar foto ${index + 1} de ${tracking.image_urls.length}`}
                className="block size-24 cursor-zoom-in overflow-hidden rounded-lg border outline-none transition-opacity hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <img
                  src={imageSrc(url)}
                  alt={`Foto ${index + 1} de ${tracking.tracking_code}`}
                  className="size-full object-cover"
                />
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card data-tour="tracking-timeline">
          <CardHeader>
            <CardTitle>Recorrido</CardTitle>
            <CardDescription>
              Historial de movimientos del paquete. No se puede borrar: para
              corregir un dato, registra una corrección.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TrackingTimeline events={tracking.events} />
          </CardContent>
        </Card>

        <Card data-tour="tracking-map">
          <CardHeader>
            <CardTitle>Mapa</CardTitle>
            <CardDescription>Ruta entre agencias.</CardDescription>
          </CardHeader>
          <CardContent>
            {hasCoords ? (
              <RouteMap events={tracking.events} />
            ) : (
              <p className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                <MapPin className="size-4" aria-hidden="true" />
                Aún no hay ubicaciones con coordenadas para dibujar el mapa.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <form onSubmit={submitCheckpoint} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>
                {correction ? "Registrar corrección" : "Registrar movimiento"}
              </DialogTitle>
              <DialogDescription>
                {correction
                  ? "Agrega un nuevo movimiento que corrige el anterior. El historial no se borra."
                  : "Actualiza el estado del paquete y deja constancia en su recorrido."}
              </DialogDescription>
            </DialogHeader>

            {formError && (
              <Alert variant="destructive">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <div className="grid gap-2">
              <Label htmlFor="checkpoint-status">Estado</Label>
              <Select
                items={PACKAGE_STATUSES.map((status) => ({
                  value: status,
                  label: packageStatusLabel(status),
                }))}
                value={form.status}
                onValueChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    status: value as PackageStatus,
                  }))
                }
              >
                <SelectTrigger id="checkpoint-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PACKAGE_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {packageStatusLabel(status)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="checkpoint-agency">Ubicación (agencia)</Label>
              <Select
                items={agencies.map((agency) => ({
                  value: agency.id,
                  label: agency.name,
                }))}
                value={form.agency_id}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, agency_id: value ?? "" }))
                }
              >
                <SelectTrigger id="checkpoint-agency" className="w-full">
                  <SelectValue placeholder="Sin ubicación" />
                </SelectTrigger>
                <SelectContent>
                  {agencies.map((agency) => (
                    <SelectItem key={agency.id} value={agency.id}>
                      {agency.name} · {agency.location}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="checkpoint-note">
                {correction ? "¿Qué se corrige?" : "Nota (opcional)"}
              </Label>
              <Input
                id="checkpoint-note"
                value={form.note}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    note: event.target.value,
                  }))
                }
                placeholder="Salió a reparto con el mensajero…"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving
                  ? "Guardando…"
                  : correction
                    ? "Registrar corrección"
                    : "Registrar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmación de estado terminal "Entregado". */}
      <AlertDialog
        open={confirmDelivered}
        onOpenChange={(open) => !open && setConfirmDelivered(false)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Marcar como entregado?</AlertDialogTitle>
            <AlertDialogDescription>
              Entregado es el estado final del paquete: se dará por finalizado.
              Asegúrate de que la entrega se completó antes de continuar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void runCheckpoint()}>
              Sí, marcar entregado
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ImageLightbox
        images={tracking.image_urls}
        index={lightboxIndex}
        onIndexChange={setLightboxIndex}
        label={`Paquete ${tracking.tracking_code}`}
      />
    </>
  );
}
