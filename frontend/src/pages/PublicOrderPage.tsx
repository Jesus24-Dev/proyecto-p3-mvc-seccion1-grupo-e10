import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, MapPin, Package } from "lucide-react";
import { ApiRequestError, trackingApi } from "@/api";
import { OrderStatusPill, PackageStatusPill } from "@/components/shared/pills";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/format";
import type { PublicOrder } from "@/types";

/** Vista pública de un envío compartido por enlace (/envio/:token). */
export function PublicOrderPage() {
  const { token = "" } = useParams();
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const result = await trackingApi.getOrder(token);
        if (!cancelled) setOrder(result);
      } catch (caught: unknown) {
        if (cancelled) return;
        setOrder(null);
        setError(
          caught instanceof ApiRequestError
            ? caught.message
            : "No se pudo obtener el envío.",
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-6 px-4 py-10">
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Package className="size-5" aria-hidden="true" />
        </span>
        <span className="text-xl font-medium tracking-tight">
          Dr Logistics · Envío
        </span>
      </div>

      {isLoading && <Skeleton className="h-80 rounded-xl" />}

      {!isLoading && error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!isLoading && order && (
        <>
          <Card>
            <CardContent className="grid gap-4 py-5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Origen</p>
                  <p className="font-medium">{order.origin.name}</p>
                  <p className="flex items-center gap-1 text-sm text-muted-foreground">
                    <MapPin className="size-3.5" aria-hidden="true" />
                    {order.origin.location}
                  </p>
                </div>
                <ArrowRight
                  className="size-5 text-muted-foreground"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Destino</p>
                  <p className="font-medium">{order.destination.name}</p>
                  <p className="flex items-center gap-1 text-sm text-muted-foreground">
                    <MapPin className="size-3.5" aria-hidden="true" />
                    {order.destination.location}
                  </p>
                </div>
                <div className="ml-auto">
                  <OrderStatusPill status={order.status} />
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-4 border-t pt-4 text-sm">
                <div>
                  <dt className="text-muted-foreground">Recibido</dt>
                  <dd className="font-medium">
                    {formatDate(order.date_received)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Llegada estimada</dt>
                  <dd className="font-medium">
                    {formatDate(order.date_arrived)}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                Paquetes ({order.packages.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              {order.packages.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Este envío aún no tiene paquetes.
                </p>
              )}
              {order.packages.map((pkg) => (
                <div
                  key={pkg.tracking_code}
                  className="flex gap-3 rounded-lg border p-3"
                >
                  {pkg.image_url ? (
                    <img
                      src={pkg.image_url}
                      alt={`Foto del paquete ${pkg.tracking_code}`}
                      loading="lazy"
                      className="size-16 shrink-0 rounded-md border object-cover"
                    />
                  ) : (
                    <span className="flex size-16 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
                      <Package className="size-6" aria-hidden="true" />
                    </span>
                  )}
                  <div className="grid min-w-0 flex-1 gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/tracking?envio_id=${encodeURIComponent(pkg.tracking_code)}`}
                        className="font-mono text-sm font-semibold underline-offset-4 hover:underline"
                      >
                        {pkg.tracking_code}
                      </Link>
                      <PackageStatusPill status={pkg.status} />
                    </div>
                    <p className="truncate text-sm text-muted-foreground">
                      {pkg.description} · {pkg.weight_kg} kg
                    </p>
                    {pkg.last_event && (
                      <p className="text-xs text-muted-foreground">
                        Último movimiento: {formatDate(pkg.last_event.created_at)}
                        {pkg.last_event.agency_name
                          ? ` en ${pkg.last_event.agency_name}`
                          : ""}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </main>
  );
}
