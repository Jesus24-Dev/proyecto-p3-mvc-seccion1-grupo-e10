import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Eye,
  Package,
  Pencil,
  Plus,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { agenciesApi, contactsApi, ordersApi, usersApi } from "@/api";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { TableFilters } from "@/components/shared/TableFilters";
import { ShareOrderDialog } from "@/components/orders/ShareOrderDialog";
import { OrderStatusPill } from "@/components/shared/pills";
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
import { useActiveAgency } from "@/context/AgencyContext";
import {
  selectableOrderStatuses,
  ORDER_STATUSES,
  formatAmount,
  formatDate,
  orderStatusLabel,
  toDateInputValue,
} from "@/lib/format";
import type { Order, TransferStatus } from "@/types";

// Fila de paquete del formulario de creación. Los números viajan como texto
// mientras se editan y se convierten al enviar.
type PackageRow = {
  description: string;
  weight_kg: string;
  contact_id: string;
};

const makePackageRow = (contactId: string): PackageRow => ({
  description: "",
  weight_kg: "",
  contact_id: contactId,
});

type FormState = {
  user_id: string;
  origin_agency_id: string;
  destination_agency_id: string;
  date_received: string;
  date_arrived: string;
  description: string;
  amount: string;
  status: TransferStatus;
};

const emptyForm: FormState = {
  user_id: "",
  origin_agency_id: "",
  destination_agency_id: "",
  date_received: "",
  date_arrived: "",
  description: "",
  amount: "",
  status: "CREATED",
};

/** Destinatario del envío: contacto del primer paquete, "Varios" si hay más de uno. */
function recipientLabel(order: Order): string {
  const contacts = new Map(
    (order.packages ?? []).map((pkg) => [pkg.contact.id, pkg.contact]),
  );
  if (contacts.size === 0) return "—";
  if (contacts.size > 1) return "Varios";
  const [only] = [...contacts.values()];
  return `${only.first_name} ${only.last_name}`.trim();
}

export function OrdersPage() {
  const { data, isLoading, error, reload } = usePageData(() =>
    Promise.all([
      ordersApi.list(),
      usersApi.list(),
      agenciesApi.list(),
      contactsApi.list(),
    ]),
  );
  const [allOrders, users, agencies, contacts] = data ?? [[], [], [], []];
  const runMutation = useMutationHandler();
  const { activeAgencyId } = useActiveAgency();

  // Alcance de subcuenta: solo los envíos que tocan la agencia activa.
  const orders = useMemo(
    () =>
      activeAgencyId
        ? allOrders.filter(
            (order) =>
              order.origin_agency_id === activeAgencyId ||
              order.destination_agency_id === activeAgencyId,
          )
        : allOrders,
    [allOrders, activeAgencyId],
  );

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  // Paquetes en línea del envío (solo al registrar, no al editar).
  const [packageRows, setPackageRows] = useState<PackageRow[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);
  const [orderToShare, setOrderToShare] = useState<Order | null>(null);
  const [notice, setNotice] = useState<{
    text: string;
    tone: "success" | "danger";
  } | null>(null);

  const userById = useMemo(
    () => new Map(users.map((user) => [user.id, user])),
    [users],
  );
  const agencyById = useMemo(
    () => new Map(agencies.map((agency) => [agency.id, agency])),
    [agencies],
  );

  const filterConfig = useMemo<TableFiltersConfig<Order>>(
    () => ({
      searchPlaceholder: "Buscar por cliente, agencia o estado",
      getSearchText: (order) =>
        [
          order.description,
          orderStatusLabel(order.status),
          userById.get(order.user_id)?.email,
          recipientLabel(order),
          agencyById.get(order.origin_agency_id)?.name,
          agencyById.get(order.destination_agency_id)?.name,
        ].join(" "),
      date: { label: "Recepción", getDate: (order) => order.date_received },
      facets: [
        {
          key: "estado",
          label: "Estado",
          getValues: (order) => order.status,
          options: ORDER_STATUSES.map((status) => ({
            value: status,
            label: orderStatusLabel(status),
          })),
        },
        {
          key: "origen",
          label: "Agencia origen",
          getValues: (order) => order.origin_agency_id,
          labelOf: (id) => agencyById.get(id)?.name ?? "—",
        },
        {
          key: "destino",
          label: "Agencia destino",
          getValues: (order) => order.destination_agency_id,
          labelOf: (id) => agencyById.get(id)?.name ?? "—",
        },
      ],
    }),
    [userById, agencyById],
  );
  const filters = useTableFilters(orders, filterConfig);
  const filteredOrders = filters.filtered;

  const {
    sorted: sortedOrders,
    sortKey,
    direction,
    toggle,
  } = useSortable(filteredOrders, {
    description: (order) => order.description,
    amount: (order) => order.amount,
    received: (order) => Date.parse(order.date_received) || 0,
    status: (order) => orderStatusLabel(order.status),
  });

  const pagination = usePagination(sortedOrders, {
    resetKey: `${sortKey}:${direction}`,
  });

  // Solo agencias activas para envíos nuevos; al editar se conserva el valor actual.
  const selectableAgencies = useMemo(
    () =>
      agencies.filter(
        (agency) =>
          agency.is_active ||
          (editingOrder !== null &&
            (agency.id === editingOrder.origin_agency_id ||
              agency.id === editingOrder.destination_agency_id)),
      ),
    [agencies, editingOrder],
  );
  const allowedStatuses = selectableOrderStatuses(editingOrder?.status ?? null);

  const canCreate =
    users.length > 0 && agencies.length > 0 && contacts.length > 0;

  function openCreate() {
    const activeAgencies = agencies.filter((agency) => agency.is_active);
    setEditingOrder(null);
    setForm({
      ...emptyForm,
      user_id: users[0]?.id ?? "",
      origin_agency_id: activeAgencies[0]?.id ?? "",
      destination_agency_id:
        activeAgencies[1]?.id ?? activeAgencies[0]?.id ?? "",
    });
    setPackageRows([makePackageRow(contacts[0]?.id ?? "")]);
    setFormError(null);
    setIsFormOpen(true);
  }

  function openEdit(order: Order) {
    setEditingOrder(order);
    setForm({
      user_id: order.user_id,
      origin_agency_id: order.origin_agency_id,
      destination_agency_id: order.destination_agency_id,
      date_received: toDateInputValue(order.date_received),
      date_arrived: toDateInputValue(order.date_arrived),
      description: order.description,
      amount: String(order.amount),
      status: order.status,
    });
    // Los paquetes se gestionan en la página de Paquetes al editar.
    setPackageRows([]);
    setFormError(null);
    setIsFormOpen(true);
  }

  function addPackageRow() {
    setPackageRows((rows) => [...rows, makePackageRow(contacts[0]?.id ?? "")]);
  }

  function removePackageRow(index: number) {
    setPackageRows((rows) => rows.filter((_, i) => i !== index));
  }

  function updatePackageRow(index: number, patch: Partial<PackageRow>) {
    setPackageRows((rows) =>
      rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const payload = {
      user_id: form.user_id,
      origin_agency_id: form.origin_agency_id,
      destination_agency_id: form.destination_agency_id,
      date_received: form.date_received,
      date_arrived: form.date_arrived,
      description: form.description,
      amount: Number(form.amount),
      status: form.status,
    };

    // Al registrar, el envío debe llevar al menos un paquete válido.
    if (!editingOrder) {
      if (packageRows.length === 0) {
        setFormError("Un envío debe incluir al menos un paquete.");
        return;
      }
      const invalid = packageRows.some(
        (row) =>
          row.description.trim() === "" ||
          !(Number(row.weight_kg) > 0) ||
          row.contact_id === "",
      );
      if (invalid) {
        setFormError(
          "Completa cada paquete: descripción, peso mayor que cero y destinatario.",
        );
        return;
      }
    }

    setIsSaving(true);
    setFormError(null);

    const failure = await runMutation(async () => {
      if (editingOrder) {
        await ordersApi.update(editingOrder.id, payload);
      } else {
        await ordersApi.create({
          ...payload,
          packages: packageRows.map((row) => ({
            description: row.description.trim(),
            weight_kg: Number(row.weight_kg),
            contact_id: row.contact_id,
          })),
        });
      }
    });

    setIsSaving(false);

    if (failure) {
      setFormError(failure);
      return;
    }

    setIsFormOpen(false);
    setNotice({
      text: editingOrder
        ? "Envío actualizado correctamente."
        : "Envío registrado correctamente.",
      tone: "success",
    });
    void reload();
  }

  async function handleDelete() {
    if (!orderToDelete) {
      return;
    }

    const failure = await runMutation(() => ordersApi.remove(orderToDelete.id));
    setOrderToDelete(null);
    setNotice(
      failure
        ? { text: failure, tone: "danger" }
        : { text: "Envío eliminado correctamente.", tone: "success" },
    );
    void reload();
  }

  return (
    <>
      <PageHeader
        title="Envíos"
        description="Órdenes de la red: cliente, ruta entre agencias, montos y estado de cada encomienda."
      >
        <Button onClick={openCreate} disabled={!canCreate} data-tour="orders-new">
          <Plus data-icon="inline-start" aria-hidden="true" />
          Registrar envío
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

      <TableFilters filters={filters} label="envíos" />

      <Card className="py-0">
        <CardContent className="px-0">
          {isLoading ? (
            <div className="grid gap-3 p-6">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-11/12" />
              <Skeleton className="h-5 w-4/5" />
            </div>
          ) : filteredOrders.length === 0 ? (
            <EmptyState
              icon={Package}
              illustration={filters.isFiltering ? "search" : "route"}
              title={
                filters.isFiltering ? "Sin resultados" : "Aún no hay envíos"
              }
              hint={
                filters.isFiltering
                  ? "Ningún envío coincide con los filtros."
                  : canCreate
                    ? "Registra la primera encomienda para empezar a mover la red."
                    : "Para registrar envíos necesitas al menos un usuario, una agencia y un contacto."
              }
              action={
                filters.isFiltering || !canCreate ? undefined : (
                  <Button variant="outline" onClick={openCreate}>
                    <Plus data-icon="inline-start" aria-hidden="true" />
                    Registrar envío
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
                      aria-sort={ariaSort("description", sortKey, direction)}
                    >
                      <SortButton
                        label="Envío"
                        columnKey="description"
                        sortKey={sortKey}
                        direction={direction}
                        onToggle={toggle}
                      />
                    </TableHead>
                    <TableHead>Ruta</TableHead>
                    <TableHead className="hidden lg:table-cell">
                      Cliente
                    </TableHead>
                    <TableHead className="hidden min-[1600px]:table-cell">
                      Registrado por
                    </TableHead>
                    <TableHead
                      className="text-right"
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
                      className="hidden md:table-cell"
                      aria-sort={ariaSort("received", sortKey, direction)}
                    >
                      <SortButton
                        label="Recibido"
                        columnKey="received"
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
                    <TableHead className="w-24 pr-6 text-right">
                      Acciones
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagination.rows.map((order) => {
                    const client = userById.get(order.user_id);
                    const origin = agencyById.get(order.origin_agency_id);
                    const destination = agencyById.get(
                      order.destination_agency_id,
                    );

                    return (
                      <TableRow key={order.id}>
                        <TableCell className="max-w-56 pl-6">
                          <span className="block truncate font-medium">
                            {order.description}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="flex items-center gap-1.5 whitespace-nowrap">
                            {origin?.name ?? "—"}
                            <ArrowRight
                              className="size-3.5 text-muted-foreground"
                              aria-hidden="true"
                            />
                            {destination?.name ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          {recipientLabel(order)}
                        </TableCell>
                        <TableCell className="hidden max-w-56 truncate text-muted-foreground min-[1600px]:table-cell">
                          {client?.email ?? "—"}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatAmount(order.amount)}
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                          {formatDate(order.date_received)}
                        </TableCell>
                        <TableCell>
                          <OrderStatusPill status={order.status} />
                        </TableCell>
                        <TableCell className="pr-6 text-right">
                          <div className="inline-flex gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              nativeButton={false}
                              aria-label={`Ver envío ${order.description}`}
                              render={<Link to={`/admin/orders/${order.id}`} />}
                            >
                              <Eye aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Editar envío ${order.description}`}
                              onClick={() => openEdit(order)}
                            >
                              <Pencil aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Compartir envío ${order.description}`}
                              data-tour="orders-share"
                              onClick={() => setOrderToShare(order)}
                            >
                              <Share2 aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              aria-label={`Eliminar envío ${order.description}`}
                              onClick={() => setOrderToDelete(order)}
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
              <TablePagination pagination={pagination} label="envíos" />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-lg" data-tour="orders-form">
          <DialogHeader>
            <DialogTitle>
              {editingOrder ? "Editar envío" : "Registrar envío"}
            </DialogTitle>
            <DialogDescription>
              Indica quién registra el envío, la ruta entre agencias y los datos
              de la encomienda.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="order-description">Descripción</Label>
              <Input
                id="order-description"
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                placeholder="Caja mediana con repuestos"
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="order-client">Registrado por</Label>
              <Select
                items={users.map((user) => ({
                  value: user.id,
                  label: user.email,
                }))}
                value={form.user_id}
                onValueChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    user_id: value as string,
                  }))
                }
              >
                <SelectTrigger id="order-client" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {users.map((user) => (
                    <SelectItem key={user.id} value={user.id}>
                      {user.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2" data-tour="orders-form-route">
              <div className="grid gap-2">
                <Label htmlFor="order-origin">Agencia de origen</Label>
                <Select
                  items={agencies.map((agency) => ({
                    value: agency.id,
                    label: agency.name,
                  }))}
                  value={form.origin_agency_id}
                  onValueChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      origin_agency_id: value as string,
                    }))
                  }
                >
                  <SelectTrigger id="order-origin" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {selectableAgencies.map((agency) => (
                      <SelectItem key={agency.id} value={agency.id}>
                        {agency.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="order-destination">Agencia de destino</Label>
                <Select
                  items={selectableAgencies.map((agency) => ({
                    value: agency.id,
                    label: agency.name,
                  }))}
                  value={form.destination_agency_id}
                  onValueChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      destination_agency_id: value as string,
                    }))
                  }
                >
                  <SelectTrigger id="order-destination" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {selectableAgencies.map((agency) => (
                      <SelectItem key={agency.id} value={agency.id}>
                        {agency.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="order-received">Fecha de recepción</Label>
                <Input
                  id="order-received"
                  type="date"
                  value={form.date_received}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      date_received: event.target.value,
                    }))
                  }
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="order-arrived">Fecha estimada de llegada</Label>
                <Input
                  id="order-arrived"
                  type="date"
                  value={form.date_arrived}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      date_arrived: event.target.value,
                    }))
                  }
                  required
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="order-amount">Monto (USD)</Label>
                <Input
                  id="order-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.amount}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      amount: event.target.value,
                    }))
                  }
                  placeholder="25.00"
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="order-status">Estado</Label>
                <Select
                  items={allowedStatuses.map((status) => ({
                    value: status,
                    label: orderStatusLabel(status),
                  }))}
                  value={form.status}
                  onValueChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      status: value as TransferStatus,
                    }))
                  }
                >
                  <SelectTrigger id="order-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {allowedStatuses.map((status) => (
                      <SelectItem key={status} value={status}>
                        {orderStatusLabel(status)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {!editingOrder && (
              <div className="grid gap-3 border-t pt-4" data-tour="orders-form-packages">
                <div className="flex items-center justify-between">
                  <div className="grid gap-0.5">
                    <Label>Paquetes</Label>
                    <p className="text-sm text-muted-foreground">
                      Un envío debe incluir al menos un paquete.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addPackageRow}
                  >
                    <Plus data-icon="inline-start" aria-hidden="true" />
                    Añadir paquete
                  </Button>
                </div>
                {packageRows.map((row, index) => (
                  <div
                    key={index}
                    className="grid gap-3 rounded-md border p-3 sm:grid-cols-[1fr_7rem_auto] sm:items-end"
                    data-tour={index === 0 ? "orders-form-package-row" : undefined}
                  >
                    <div className="grid gap-2">
                      <Label htmlFor={`package-description-${index}`}>
                        Descripción
                      </Label>
                      <Input
                        id={`package-description-${index}`}
                        value={row.description}
                        onChange={(event) =>
                          updatePackageRow(index, {
                            description: event.target.value,
                          })
                        }
                        placeholder="Sobre con documentos"
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor={`package-weight-${index}`}>
                        Peso (kg)
                      </Label>
                      <Input
                        id={`package-weight-${index}`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={row.weight_kg}
                        onChange={(event) =>
                          updatePackageRow(index, {
                            weight_kg: event.target.value,
                          })
                        }
                        placeholder="1.50"
                      />
                    </div>
                    <div
                      className="grid gap-2 sm:col-span-2"
                      data-tour={index === 0 ? "orders-form-recipient" : undefined}
                    >
                      <Label htmlFor={`package-contact-${index}`}>
                        Destinatario
                      </Label>
                      <Select
                        items={contacts.map((contact) => ({
                          value: contact.id,
                          label: `${contact.first_name} ${contact.last_name}`,
                        }))}
                        value={row.contact_id}
                        onValueChange={(value) =>
                          updatePackageRow(index, {
                            contact_id: value as string,
                          })
                        }
                      >
                        <SelectTrigger
                          id={`package-contact-${index}`}
                          className="w-full"
                        >
                          <SelectValue />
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
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive sm:col-start-3 sm:row-start-1"
                      aria-label={`Quitar paquete ${index + 1}`}
                      disabled={packageRows.length === 1}
                      onClick={() => removePackageRow(index)}
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {formError && (
              <Alert variant="destructive">
                <AlertDescription className="whitespace-pre-line">
                  {formError}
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
              <Button type="submit" disabled={isSaving} data-tour="orders-form-save">
                {isSaving
                  ? "Guardando…"
                  : editingOrder
                    ? "Guardar cambios"
                    : "Registrar envío"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ShareOrderDialog
        order={orderToShare}
        onClose={() => setOrderToShare(null)}
      />

      <AlertDialog
        open={Boolean(orderToDelete)}
        onOpenChange={(open) => !open && setOrderToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este envío?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará el envío "{orderToDelete?.description}". Esta acción
              no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => void handleDelete()}
            >
              Eliminar envío
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
