import { useMemo, useState } from "react";
import { Download, ScrollText, Search } from "lucide-react";
import { toast } from "sonner";
import { agenciesApi, auditApi } from "@/api";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { downloadCsv } from "@/lib/csv";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usePageData } from "@/hooks/usePageData";
import { ariaSort, SortButton, useSortable } from "@/hooks/useSortable";
import { cn } from "@/lib/utils";

// Etiqueta y tono legibles para cada acción registrada.
const ACTION_META: Record<string, { label: string; className: string }> = {
  "user.create": { label: "Creó usuario", className: "bg-info text-info-foreground" },
  "user.delete": { label: "Eliminó usuario", className: "bg-destructive/10 text-destructive" },
  "client.create": { label: "Creó cliente", className: "bg-info text-info-foreground" },
  "client.delete": { label: "Eliminó cliente", className: "bg-destructive/10 text-destructive" },
  "package.create": { label: "Registró paquete", className: "bg-info text-info-foreground" },
  "package.status_change": { label: "Cambió estado", className: "bg-warning text-warning-foreground" },
  "payment.create": { label: "Registró pago", className: "bg-info text-info-foreground" },
  "payment.validate": { label: "Validó pago", className: "bg-success text-success-foreground" },
  "payment.reject": { label: "Rechazó pago", className: "bg-destructive/10 text-destructive" },
};

const ENTITY_FILTERS = [
  { value: "ALL", label: "Todo" },
  { value: "user", label: "Usuarios" },
  { value: "client", label: "Clientes" },
  { value: "package", label: "Paquetes" },
  { value: "payment", label: "Pagos" },
];

function actionMeta(action: string) {
  return (
    ACTION_META[action] ?? {
      label: action,
      className: "bg-muted text-muted-foreground",
    }
  );
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString("es-VE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AuditPage() {
  const { data, isLoading, error } = usePageData(() =>
    Promise.all([auditApi.list(), agenciesApi.list()]),
  );
  const [logs, agencies] = data ?? [[], []];
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("ALL");
  // Filtro por subcuenta: "ALL" = todas; si no, solo acciones de esa agencia.
  const [agencyFilter, setAgencyFilter] = useState("ALL");

  const agencyNameById = useMemo(
    () => new Map(agencies.map((agency) => [agency.id, agency.name])),
    [agencies],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (logs ?? []).filter((log) => {
      if (entityFilter !== "ALL" && log.entity !== entityFilter) {
        return false;
      }
      if (agencyFilter !== "ALL" && log.agency_id !== agencyFilter) {
        return false;
      }
      if (!query) return true;
      return (
        log.user_email.toLowerCase().includes(query) ||
        log.detail.toLowerCase().includes(query) ||
        actionMeta(log.action).label.toLowerCase().includes(query)
      );
    });
  }, [logs, search, entityFilter, agencyFilter]);

  const { sorted, sortKey, direction, toggle } = useSortable(filtered, {
    date: (log) => log.created_at,
    user: (log) => log.user_email.toLowerCase(),
    action: (log) => actionMeta(log.action).label.toLowerCase(),
  });

  function exportLogs() {
    if (sorted.length === 0) {
      toast.error("No hay registros para exportar.");
      return;
    }
    downloadCsv(
      `auditoria-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        { header: "Fecha", value: (log) => formatDateTime(log.created_at) },
        { header: "Usuario", value: (log) => log.user_email },
        { header: "Acción", value: (log) => actionMeta(log.action).label },
        { header: "Entidad", value: (log) => log.entity },
        { header: "ID entidad", value: (log) => log.entity_id ?? "" },
        { header: "Detalle", value: (log) => log.detail },
      ],
      sorted,
    );
    toast.success(`${sorted.length} registro(s) exportado(s).`);
  }

  return (
    <>
      <PageHeader
        title="Auditoría"
        description="Bitácora de acciones críticas del personal: quién hizo qué y cuándo."
      >
        <Button
          variant="outline"
          onClick={exportLogs}
          disabled={isLoading || sorted.length === 0}
        >
          <Download data-icon="inline-start" aria-hidden="true" />
          Exportar CSV
        </Button>
      </PageHeader>

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative max-w-xs flex-1">
          <Search
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por usuario, acción o detalle"
            aria-label="Buscar en la auditoría"
            className="pl-9"
          />
        </div>
        <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
          {ENTITY_FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              aria-pressed={entityFilter === filter.value}
              onClick={() => setEntityFilter(filter.value)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                entityFilter === filter.value
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>
        {agencies.length > 0 && (
          <Select
            items={[
              { value: "ALL", label: "Todas las subcuentas" },
              ...agencies.map((agency) => ({
                value: agency.id,
                label: agency.name,
              })),
            ]}
            value={agencyFilter}
            onValueChange={(value) => setAgencyFilter(value as string)}
          >
            <SelectTrigger aria-label="Filtrar por subcuenta" className="w-56">
              <SelectValue placeholder="Todas las subcuentas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todas las subcuentas</SelectItem>
              {agencies.map((agency) => (
                <SelectItem key={agency.id} value={agency.id}>
                  {agency.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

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
              icon={ScrollText}
              illustration={search || entityFilter !== "ALL" || agencyFilter !== "ALL" ? "search" : "document"}
              title={search || entityFilter !== "ALL" || agencyFilter !== "ALL" ? "Sin resultados" : "Sin registros de auditoría"}
              hint={
                search || entityFilter !== "ALL" || agencyFilter !== "ALL"
                  ? "Ninguna acción coincide con el filtro."
                  : "Las acciones críticas (altas, cambios de estado, validaciones) aparecerán aquí."
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead
                    className="pl-6"
                    aria-sort={ariaSort("date", sortKey, direction)}
                  >
                    <SortButton
                      label="Fecha"
                      columnKey="date"
                      sortKey={sortKey}
                      direction={direction}
                      onToggle={toggle}
                    />
                  </TableHead>
                  <TableHead aria-sort={ariaSort("user", sortKey, direction)}>
                    <SortButton
                      label="Usuario"
                      columnKey="user"
                      sortKey={sortKey}
                      direction={direction}
                      onToggle={toggle}
                    />
                  </TableHead>
                  <TableHead aria-sort={ariaSort("action", sortKey, direction)}>
                    <SortButton
                      label="Acción"
                      columnKey="action"
                      sortKey={sortKey}
                      direction={direction}
                      onToggle={toggle}
                    />
                  </TableHead>
                  <TableHead className="hidden pr-6 md:table-cell">
                    Detalle
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((log) => {
                  const meta = actionMeta(log.action);
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="pl-6 whitespace-nowrap text-muted-foreground tabular-nums">
                        {formatDateTime(log.created_at)}
                      </TableCell>
                      <TableCell className="font-medium">
                        {log.user_email}
                      </TableCell>
                      <TableCell>
                        <Badge className={meta.className}>{meta.label}</Badge>
                      </TableCell>
                      <TableCell className="hidden pr-6 text-sm text-muted-foreground md:table-cell">
                        {log.detail || "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
