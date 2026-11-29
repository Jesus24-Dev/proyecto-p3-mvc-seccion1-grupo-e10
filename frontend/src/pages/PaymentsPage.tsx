import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BadgeCheck, Banknote, CircleSlash, Plus, Trash2 } from "lucide-react";
import {
  configApi,
  contactsApi,
  ordersApi,
  packagesApi,
  paymentsApi,
  type OrderBalance,
} from "@/api";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { TableFilters } from "@/components/shared/TableFilters";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useMutationHandler, usePageData } from "@/hooks/usePageData";
import {
  useTableFilters,
  type TableFiltersConfig,
} from "@/hooks/useTableFilters";
import { TablePagination } from "@/components/shared/TablePagination";
import { usePagination } from "@/hooks/usePagination";
import { ariaSort, SortButton, useSortable } from "@/hooks/useSortable";
import { formatDate } from "@/lib/format";
import { formatBs, formatUsd, formatUsdWithBs } from "@/lib/currency";
import { cn } from "@/lib/utils";
import type {
  Payment,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
} from "@/types";

const STATUS_META: Record<PaymentStatus, { label: string; className: string }> =
  {
    PENDING: {
      label: "Pendiente",
      className: "bg-warning text-warning-foreground",
    },
    APPROVED: {
      label: "Aprobado",
      className: "bg-success text-success-foreground",
    },
    REJECTED: {
      label: "Rechazado",
      className: "bg-destructive/10 text-destructive",
    },
  };

const METHOD_META: Record<PaymentMethod, string> = {
  TRANSFER: "Transferencia",
  MOBILE_PAYMENT: "Pago móvil",
  CASH: "Efectivo",
};

const KIND_META: Record<PaymentKind, { label: string; className: string }> = {
  PREPAID: {
    label: "Envío pagado",
    className: "bg-primary/10 text-primary",
  },
  COLLECT: {
    label: "Cobro destino",
    className:
      "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  },
};

const emptyForm = {
  reference: "",
  amount: "",
  paid_at: new Date().toISOString().slice(0, 10),
  contact_id: "",
  package_id: "",
  order_id: "",
  method: "TRANSFER" as PaymentMethod,
  kind: "PREPAID" as PaymentKind,
  note: "",
};

function contactName(payment: Payment): string {
  if (!payment.contact) return "—";
  return `${payment.contact.first_name} ${payment.contact.last_name}`.trim();
}

export function PaymentsPage() {
  const { data, isLoading, error, reload } = usePageData(() =>
    Promise.all([
      paymentsApi.list(),
      contactsApi.list(),
      packagesApi.list(),
      ordersApi.list(),
      configApi.get(),
    ]),
  );
  const payments = data?.[0] ?? [];
  const contacts = data?.[1] ?? [];
  const packages = data?.[2] ?? [];
  const orders = data?.[3] ?? [];
  const bsRate = data?.[4]?.bs_rate ?? 0;
  const formatAmount = (usd: number) => formatUsdWithBs(usd, bsRate);
  const runMutation = useMutationHandler();

  const [notice, setNotice] = useState<{
    text: string;
    tone: "success" | "danger";
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Payment | null>(null);
  const [toValidate, setToValidate] = useState<Payment | null>(null);
  const [toReject, setToReject] = useState<Payment | null>(null);

  // Saldo del envío elegido (se descarta si cambia la selección).
  const [balanceState, setBalanceState] = useState<OrderBalance | null>(null);
  useEffect(() => {
    if (!form.order_id) return;
    let cancelled = false;
    paymentsApi
      .balance(form.order_id)
      .then((result) => {
        if (!cancelled) setBalanceState(result);
      })
      .catch(() => {
        if (!cancelled) setBalanceState(null);
      });
    return () => {
      cancelled = true;
    };
  }, [form.order_id, isFormOpen]);
  const balance =
    form.order_id && balanceState?.order_id === form.order_id
      ? balanceState
      : null;
  const formAmount = Number(form.amount);
  const exceedsBalance =
    balance !== null &&
    Number.isFinite(formAmount) &&
    formAmount > balance.balance + 0.005;

  // Envíos del cliente elegido (envío → paquetes → contacto).
  const orderOptions = useMemo(() => {
    const byOrder = new Map<string, Set<string>>();
    for (const pkg of packages) {
      if (!pkg.order_id) continue;
      const set = byOrder.get(pkg.order_id) ?? new Set<string>();
      set.add(pkg.contact_id);
      byOrder.set(pkg.order_id, set);
    }
    return orders.filter((order) => {
      const contactsOfOrder = byOrder.get(order.id);
      if (!contactsOfOrder) return false;
      return !form.contact_id || contactsOfOrder.has(form.contact_id);
    });
  }, [orders, packages, form.contact_id]);

  const filterConfig = useMemo<TableFiltersConfig<Payment>>(
    () => ({
      searchPlaceholder: "Buscar por referencia, banco o cliente",
      getSearchText: (payment) =>
        [payment.reference, payment.bank, contactName(payment)].join(" "),
      date: { label: "Fecha de pago", getDate: (payment) => payment.paid_at },
      facets: [
        {
          key: "estado",
          label: "Estado",
          getValues: (payment) => payment.status,
          options: (Object.keys(STATUS_META) as PaymentStatus[]).map(
            (value) => ({ value, label: STATUS_META[value].label }),
          ),
        },
        {
          key: "metodo",
          label: "Método",
          getValues: (payment) => payment.method,
          options: (Object.keys(METHOD_META) as PaymentMethod[]).map(
            (value) => ({ value, label: METHOD_META[value] }),
          ),
        },
        {
          key: "tipo",
          label: "Tipo",
          getValues: (payment) => payment.kind,
          options: (Object.keys(KIND_META) as PaymentKind[]).map((value) => ({
            value,
            label: KIND_META[value].label,
          })),
        },
      ],
    }),
    [],
  );
  const filters = useTableFilters(payments, filterConfig);
  const filtered = filters.filtered;

  const { sorted, sortKey, direction, toggle } = useSortable(filtered, {
    reference: (p) => p.reference.toLowerCase(),
    contact: (p) => contactName(p).toLowerCase(),
    amount: (p) => p.amount,
    paid: (p) => p.paid_at,
    status: (p) => STATUS_META[p.status].label,
  });

  const pagination = usePagination(sorted, {
    resetKey: `${sortKey}:${direction}`,
  });

  const totals = useMemo(() => {
    const pending = payments.filter((p) => p.status === "PENDING");
    const approved = payments.filter((p) => p.status === "APPROVED");
    return {
      pending: pending.length,
      pendingAmount: pending.reduce((sum, p) => sum + p.amount, 0),
      approvedAmount: approved.reduce((sum, p) => sum + p.amount, 0),
    };
  }, [payments]);

  function openCreate() {
    setForm({ ...emptyForm, paid_at: new Date().toISOString().slice(0, 10) });
    setFormError(null);
    setIsFormOpen(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    // La referencia solo es obligatoria fuera del efectivo.
    if (form.method !== "CASH" && !form.reference.trim()) {
      setFormError("Ingresa la referencia bancaria.");
      return;
    }
    if (!form.contact_id) {
      setFormError("Selecciona el cliente que reporta el pago.");
      return;
    }
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError("El monto debe ser mayor a 0.");
      return;
    }
    setIsSaving(true);
    setFormError(null);
    const failure = await runMutation(async () => {
      await paymentsApi.create({
        reference: form.reference.trim() || undefined,
        amount,
        paid_at: new Date(form.paid_at).toISOString(),
        contact_id: form.contact_id,
        package_id: form.package_id || undefined,
        order_id: form.order_id || undefined,
        method: form.method,
        kind: form.kind,
        note: form.note.trim(),
      });
    });
    setIsSaving(false);
    if (failure) {
      setFormError(failure);
      return;
    }
    setIsFormOpen(false);
    setNotice({ text: "Pago registrado como pendiente.", tone: "success" });
    void reload();
  }

  async function runAction(
    id: string,
    action: () => Promise<unknown>,
    okText: string,
  ) {
    setBusyId(id);
    const failure = await runMutation(async () => {
      await action();
    });
    setBusyId(null);
    setNotice(
      failure
        ? { text: failure, tone: "danger" }
        : { text: okText, tone: "success" },
    );
    void reload();
  }

  async function handleDelete() {
    if (!toDelete) return;
    const target = toDelete;
    setToDelete(null);
    await runAction(
      target.id,
      () => paymentsApi.remove(target.id),
      "Pago eliminado.",
    );
  }

  async function handleValidate() {
    if (!toValidate) return;
    const target = toValidate;
    setToValidate(null);
    await runAction(
      target.id,
      () => paymentsApi.validate(target.id),
      "Pago validado con el banco.",
    );
  }

  async function handleReject() {
    if (!toReject) return;
    const target = toReject;
    setToReject(null);
    await runAction(
      target.id,
      () => paymentsApi.reject(target.id),
      "Pago rechazado.",
    );
  }

  return (
    <>
      <PageHeader
        title="Pagos"
        description="Pagos reportados por los clientes y su validación contra el banco (simulada)."
      >
        <Button onClick={openCreate} data-tour="payments-new">
          <Plus data-icon="inline-start" aria-hidden="true" />
          Registrar pago
        </Button>
      </PageHeader>

      {notice && (
        <Alert
          variant={notice.tone === "danger" ? "destructive" : "default"}
          className="mb-4"
        >
          <AlertDescription>{notice.text}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <SummaryTile
          label="Pagos pendientes"
          value={String(totals.pending)}
          hint={`${formatUsd(totals.pendingAmount)} por validar`}
        />
        <SummaryTile
          label="Ingresos validados"
          value={formatUsd(totals.approvedAmount)}
          hint={
            formatBs(totals.approvedAmount, bsRate)
              ? `≈ ${formatBs(totals.approvedAmount, bsRate)} · pagos aprobados`
              : "Pagos aprobados"
          }
        />
        <SummaryTile
          label="Total de registros"
          value={String(payments.length)}
          hint="Pagos en el sistema"
        />
      </div>

      <TableFilters filters={filters} label="pagos" />

      <Card className="py-0">
        <CardContent className="px-0">
          {isLoading ? (
            <div className="grid gap-3 p-6">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-11/12" />
              <Skeleton className="h-5 w-4/5" />
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Banknote}
              illustration={filters.isFiltering ? "search" : "payment"}
              title={
                filters.isFiltering ? "Sin resultados" : "Aún no hay pagos"
              }
              hint={
                filters.isFiltering
                  ? "Ningún pago coincide con el filtro."
                  : "Registra un pago reportado por un cliente para validarlo con el banco."
              }
              action={
                filters.isFiltering ? undefined : (
                  <Button variant="outline" onClick={openCreate}>
                    <Plus data-icon="inline-start" aria-hidden="true" />
                    Registrar pago
                  </Button>
                )
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead
                      className="pl-6"
                      aria-sort={ariaSort("reference", sortKey, direction)}
                    >
                      <SortButton
                        label="Referencia"
                        columnKey="reference"
                        sortKey={sortKey}
                        direction={direction}
                        onToggle={toggle}
                      />
                    </TableHead>
                    <TableHead
                      aria-sort={ariaSort("contact", sortKey, direction)}
                    >
                      <SortButton
                        label="Cliente"
                        columnKey="contact"
                        sortKey={sortKey}
                        direction={direction}
                        onToggle={toggle}
                      />
                    </TableHead>
                    <TableHead
                      className="hidden md:table-cell"
                      aria-sort={ariaSort("amount", sortKey, direction)}
                    >
                      <SortButton
                        label="Monto"
                        columnKey="amount"
                        sortKey={sortKey}
                        direction={direction}
                        onToggle={toggle}
                      />
                    </TableHead>
                    <TableHead
                      className="hidden lg:table-cell"
                      aria-sort={ariaSort("paid", sortKey, direction)}
                    >
                      <SortButton
                        label="Fecha pago"
                        columnKey="paid"
                        sortKey={sortKey}
                        direction={direction}
                        onToggle={toggle}
                      />
                    </TableHead>
                    <TableHead
                      aria-sort={ariaSort("status", sortKey, direction)}
                    >
                      <SortButton
                        label="Estado"
                        columnKey="status"
                        sortKey={sortKey}
                        direction={direction}
                        onToggle={toggle}
                      />
                    </TableHead>
                    <TableHead className="w-40 pr-6 text-right">
                      Acciones
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagination.rows.map((payment) => {
                    const meta = STATUS_META[payment.status];
                    const busy = busyId === payment.id;
                    return (
                      <TableRow key={payment.id}>
                        <TableCell className="pl-6">
                          <span className="font-mono text-sm">
                            {payment.reference}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {payment.bank} · {METHOD_META[payment.method]}
                          </span>
                        </TableCell>
                        <TableCell className="font-medium">
                          <span className="block">{contactName(payment)}</span>
                          <span className="mt-1 inline-flex items-center gap-1.5">
                            <Badge
                              className={cn(
                                "text-[11px]",
                                KIND_META[payment.kind].className,
                              )}
                            >
                              {KIND_META[payment.kind].label}
                            </Badge>
                            {payment.package && (
                              <span
                                className="font-mono text-xs text-muted-foreground"
                                title={payment.package.description}
                              >
                                {payment.package.tracking_code}
                              </span>
                            )}
                          </span>
                        </TableCell>
                        <TableCell className="hidden tabular-nums md:table-cell">
                          <span className="block">
                            {formatUsd(payment.amount)}
                          </span>
                          {formatBs(payment.amount, bsRate) && (
                            <span className="block text-xs text-muted-foreground">
                              {formatBs(payment.amount, bsRate)}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="hidden text-muted-foreground tabular-nums lg:table-cell">
                          {formatDate(payment.paid_at)}
                        </TableCell>
                        <TableCell>
                          <Badge className={meta.className}>{meta.label}</Badge>
                        </TableCell>
                        <TableCell className="pr-6">
                          <div className="flex items-center justify-end gap-1">
                            {payment.status === "PENDING" && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={busy}
                                  aria-label={`Validar pago ${payment.reference}`}
                                  data-tour="payments-validate"
                                  onClick={() => setToValidate(payment)}
                                >
                                  <BadgeCheck
                                    data-icon="inline-start"
                                    aria-hidden="true"
                                  />
                                  Validar
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  disabled={busy}
                                  aria-label={`Rechazar pago ${payment.reference}`}
                                  onClick={() => setToReject(payment)}
                                >
                                  <CircleSlash aria-hidden="true" />
                                </Button>
                              </>
                            )}
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              aria-label={`Eliminar pago ${payment.reference}`}
                              onClick={() => setToDelete(payment)}
                            >
                              <Trash2 aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <TablePagination pagination={pagination} label="pagos" />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-md" data-tour="payments-form">
          <form onSubmit={handleSubmit} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Registrar pago</DialogTitle>
              <DialogDescription>
                El pago queda pendiente hasta validarlo contra el banco.
              </DialogDescription>
            </DialogHeader>
            {formError && (
              <Alert variant="destructive">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}
            <div className="grid gap-2" data-tour="payments-form-kind">
              <Label>Concepto del pago</Label>
              <div className="inline-flex w-full rounded-lg border bg-muted/40 p-0.5">
                {(
                  [
                    { value: "PREPAID", label: "Envío pagado" },
                    { value: "COLLECT", label: "Cobro destino" },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={form.kind === option.value}
                    onClick={() =>
                      setForm((c) => ({ ...c, kind: option.value }))
                    }
                    className={cn(
                      "flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                      form.kind === option.value
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {form.kind === "PREPAID"
                  ? "El remitente paga el envío en origen."
                  : "El destinatario paga al recibir el paquete."}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2" data-tour="payments-form-method">
                <Label htmlFor="pay-method">Medio de pago</Label>
                <Select
                  items={(Object.keys(METHOD_META) as PaymentMethod[]).map(
                    (value) => ({ value, label: METHOD_META[value] }),
                  )}
                  value={form.method}
                  onValueChange={(value) =>
                    setForm((c) => ({ ...c, method: value as PaymentMethod }))
                  }
                >
                  <SelectTrigger id="pay-method" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(METHOD_META) as PaymentMethod[]).map(
                      (value) => (
                        <SelectItem key={value} value={value}>
                          {METHOD_META[value]}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="pay-reference">
                  {form.method === "CASH"
                    ? "Referencia (opcional)"
                    : "Referencia"}
                </Label>
                <Input
                  id="pay-reference"
                  value={form.reference}
                  onChange={(event) =>
                    setForm((c) => ({ ...c, reference: event.target.value }))
                  }
                  placeholder={
                    form.method === "CASH" ? "Recibo / caja" : "p. ej. 01234567"
                  }
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="pay-package">Paquete (opcional)</Label>
              <Select
                items={[
                  { value: "none", label: "Sin paquete" },
                  ...packages.map((pkg) => ({
                    value: pkg.id,
                    label: `${pkg.tracking_code} · ${pkg.description}`,
                  })),
                ]}
                value={form.package_id || "none"}
                onValueChange={(value) => {
                  const packageId = value === "none" ? "" : (value ?? "");
                  const pkg = packages.find((p) => p.id === packageId);
                  setForm((c) => ({
                    ...c,
                    package_id: packageId,
                    // Al elegir un paquete, hereda su contacto destinatario.
                    contact_id: pkg ? pkg.contact_id : c.contact_id,
                  }));
                }}
              >
                <SelectTrigger id="pay-package" className="w-full">
                  <SelectValue placeholder="Sin paquete" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin paquete</SelectItem>
                  {packages.map((pkg) => (
                    <SelectItem key={pkg.id} value={pkg.id}>
                      {pkg.tracking_code} · {pkg.description}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2" data-tour="payments-form-order">
              <Label htmlFor="pay-order">Envío (opcional)</Label>
              <Select
                items={[
                  { value: "none", label: "Sin envío" },
                  ...orderOptions.map((order) => ({
                    value: order.id,
                    label: `${order.description} · ${formatAmount(order.amount)}`,
                  })),
                ]}
                value={form.order_id || "none"}
                onValueChange={(value) =>
                  setForm((c) => ({
                    ...c,
                    order_id: value === "none" ? "" : (value ?? ""),
                  }))
                }
              >
                <SelectTrigger id="pay-order" className="w-full">
                  <SelectValue placeholder="Sin envío" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin envío</SelectItem>
                  {orderOptions.map((order) => (
                    <SelectItem key={order.id} value={order.id}>
                      {order.description} · {formatAmount(order.amount)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {balance && (
                <p className="text-xs text-muted-foreground">
                  Saldo pendiente: {formatAmount(balance.balance)} (envío{" "}
                  {formatAmount(balance.amount)}, pagado{" "}
                  {formatAmount(balance.paid)}).
                </p>
              )}
            </div>
            <div className="grid gap-2" data-tour="payments-form-contact">
              <Label htmlFor="pay-contact">Cliente</Label>
              <Select
                items={contacts.map((contact) => ({
                  value: contact.id,
                  label: `${contact.first_name} ${contact.last_name}`,
                }))}
                value={form.contact_id}
                onValueChange={(value) =>
                  setForm((c) => ({ ...c, contact_id: value ?? "" }))
                }
              >
                <SelectTrigger id="pay-contact" className="w-full">
                  <SelectValue placeholder="Selecciona un cliente" />
                </SelectTrigger>
                <SelectContent>
                  {contacts.map((contact) => (
                    <SelectItem key={contact.id} value={contact.id}>
                      {contact.first_name} {contact.last_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2" data-tour="payments-form-amount">
                <Label htmlFor="pay-amount">Monto (USD)</Label>
                <Input
                  id="pay-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.amount}
                  onChange={(event) =>
                    setForm((c) => ({ ...c, amount: event.target.value }))
                  }
                  placeholder="25.00"
                />
                {formatBs(formAmount, bsRate) && formAmount > 0 && (
                  <p className="text-xs text-muted-foreground">
                    ≈ {formatBs(formAmount, bsRate)}
                  </p>
                )}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="pay-date">Fecha del pago</Label>
                <Input
                  id="pay-date"
                  type="date"
                  value={form.paid_at}
                  onChange={(event) =>
                    setForm((c) => ({ ...c, paid_at: event.target.value }))
                  }
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="pay-note">Nota (opcional)</Label>
              <Input
                id="pay-note"
                value={form.note}
                onChange={(event) =>
                  setForm((c) => ({ ...c, note: event.target.value }))
                }
                placeholder="Detalle o comentario"
              />
            </div>
            {exceedsBalance && balance && (
              <Alert variant="destructive">
                <AlertDescription>
                  El monto supera el saldo pendiente (
                  {formatAmount(balance.balance)}). El servidor rechazará el
                  pago.
                </AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsFormOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isSaving} data-tour="payments-form-save">
                {isSaving ? "Guardando…" : "Registrar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(toDelete)}
        onOpenChange={(open) => !open && setToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este pago?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará el registro de la referencia {toDelete?.reference}.
              Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => void handleDelete()}
            >
              Eliminar pago
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(toValidate)}
        onOpenChange={(open) => !open && setToValidate(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Validar este pago?</AlertDialogTitle>
            <AlertDialogDescription>
              Confirma que la referencia {toValidate?.reference} por{" "}
              {toValidate ? formatAmount(toValidate.amount) : ""} aparece en{" "}
              {toValidate?.bank}. El pago pasará a estado aprobado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleValidate()}>
              Validar pago
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(toReject)}
        onOpenChange={(open) => !open && setToReject(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Rechazar este pago?</AlertDialogTitle>
            <AlertDialogDescription>
              La referencia {toReject?.reference} por{" "}
              {toReject ? formatAmount(toReject.amount) : ""} no se pudo
              confirmar en {toReject?.bank}. El pago quedará marcado como
              rechazado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => void handleReject()}
            >
              Rechazar pago
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function SummaryTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <Card className="py-4">
      <CardContent className="px-5">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
          {value}
        </p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}
