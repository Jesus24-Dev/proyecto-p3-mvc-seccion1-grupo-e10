import type { PackageStatus, TransferStatus } from "../types";

// Las fechas se guardan como medianoche UTC; formatear en UTC evita
// que la zona local (VET, UTC-4) las corra un día hacia atrás.
const dateFormatter = new Intl.DateTimeFormat("es-VE", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const amountFormatter = new Intl.NumberFormat("es-VE", {
  style: "currency",
  currency: "USD",
});

export function formatDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  return Number.isNaN(parsed.getTime()) ? "—" : dateFormatter.format(parsed);
}

export function formatAmount(amount: number): string {
  return amountFormatter.format(amount);
}

/** Convierte un ISO a valor de <input type="date"> (YYYY-MM-DD). */
export function toDateInputValue(isoDate: string): string {
  const parsed = new Date(isoDate);
  return Number.isNaN(parsed.getTime())
    ? ""
    : parsed.toISOString().slice(0, 10);
}

export const ORDER_STATUSES: TransferStatus[] = [
  "CREATED",
  "PENDING_PAYMENT",
  "IN_REVIEW",
  "PROCESSING",
  "READY_FOR_PICKUP",
  "COMPLETED",
  "CANCELLED",
  "FAILED",
  "REFUNDED",
];

// Transiciones permitidas (espejo del backend). CANCELLED y REFUNDED son finales.
export const ORDER_TRANSITIONS: Record<TransferStatus, TransferStatus[]> = {
  CREATED: ["PENDING_PAYMENT", "PROCESSING", "CANCELLED"],
  PENDING_PAYMENT: ["PROCESSING", "CANCELLED"],
  IN_REVIEW: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["READY_FOR_PICKUP", "COMPLETED", "FAILED", "CANCELLED"],
  READY_FOR_PICKUP: ["COMPLETED", "FAILED"],
  FAILED: ["PROCESSING", "CANCELLED", "REFUNDED"],
  COMPLETED: ["REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
};

/** Estados que el selector ofrece: el actual más los siguientes permitidos. */
export function selectableOrderStatuses(
  current: TransferStatus | null,
): TransferStatus[] {
  if (current === null) {
    return ORDER_STATUSES.filter((status) => status !== "IN_REVIEW");
  }
  return ORDER_STATUSES.filter(
    (status) => status === current || ORDER_TRANSITIONS[current].includes(status),
  );
}

export function orderStatusLabel(status: TransferStatus): string {
  const labels: Record<TransferStatus, string> = {
    CREATED: "Registrado",
    PENDING_PAYMENT: "Pago pendiente",
    IN_REVIEW: "En revisión",
    PROCESSING: "En ruta",
    READY_FOR_PICKUP: "Disponible para retiro",
    COMPLETED: "Completado",
    CANCELLED: "Cancelado",
    FAILED: "Fallido",
    REFUNDED: "Reembolsado",
  };

  return labels[status];
}

/** Agrupa el estado en un tono semántico para las píldoras de la UI. */
export function orderStatusTone(
  status: TransferStatus,
): "neutral" | "pending" | "success" | "danger" {
  switch (status) {
    case "COMPLETED":
    case "READY_FOR_PICKUP":
      return "success";
    case "CANCELLED":
    case "FAILED":
    case "REFUNDED":
      return "danger";
    case "CREATED":
      return "neutral";
    default:
      return "pending";
  }
}

export const PACKAGE_STATUSES: PackageStatus[] = [
  "RECEIVED",
  "IN_TRANSIT",
  "IN_WAREHOUSE",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "RETURNED",
];

export function packageStatusLabel(status: PackageStatus): string {
  const labels: Record<PackageStatus, string> = {
    RECEIVED: "Recibido",
    IN_TRANSIT: "En tránsito",
    IN_WAREHOUSE: "En almacén",
    OUT_FOR_DELIVERY: "En reparto",
    DELIVERED: "Entregado",
    RETURNED: "Devuelto",
  };

  return labels[status];
}

export function packageStatusTone(
  status: PackageStatus,
): "neutral" | "pending" | "success" | "danger" {
  switch (status) {
    case "DELIVERED":
      return "success";
    case "RETURNED":
      return "danger";
    case "RECEIVED":
      return "neutral";
    default:
      return "pending";
  }
}
