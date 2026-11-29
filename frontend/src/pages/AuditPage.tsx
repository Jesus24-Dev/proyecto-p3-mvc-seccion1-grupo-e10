import { useMemo } from "react";
import { Download, ScrollText } from "lucide-react";
import { toast } from "sonner";
import { agenciesApi, auditApi } from "@/api";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { TableFilters } from "@/components/shared/TableFilters";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  useTableFilters,
  type TableFiltersConfig,
} from "@/hooks/useTableFilters";
import { TablePagination } from "@/components/shared/TablePagination";
import { usePagination } from "@/hooks/usePagination";
import { ariaSort, SortButton, useSortable } from "@/hooks/useSortable";
import type { AuditLog } from "@/types";

// Etiqueta y tono legibles para cada acción registrada.
const ACTION_META: Record<string, { label: string; className: string }> = {
  "user.create": {
    label: "Creó usuario",
    className: "bg-info text-info-foreground",
  },
  "user.delete": {
    label: "Eliminó usuario",
    className: "bg-destructive/10 text-destructive",
  },
  "client.create": {
    label: "Creó cliente",
    className: "bg-info text-info-foreground",
  },
  "client.delete": {
    label: "Eliminó cliente",
    className: "bg-destructive/10 text-destructive",
  },
  "package.create": {
    label: "Registró paquete",
    className: "bg-info text-info-foreground",
  },
  "package.status_change": {
    label: "Cambió estado",
    className: "bg-warning text-warning-foreground",
  },
  "payment.create": {
    label: "Registró pago",
    className: "bg-info text-info-foreground",
  },
  "payment.validate": {
    label: "Validó pago",
    className: "bg-success text-success-foreground",
  },
  "payment.reject": {
    label: "Rechazó pago",
    className: "bg-destructive/10 text-destructive",
  },
};

const ENTITY_LABELS: Record<string, string> = {
  user: "Usuarios",
  client: "Clientes",
  package: "Paquetes",
  payment: "Pagos",
};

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

  const filterConfig = useMemo<TableFiltersConfig<AuditLog>>(
    () => ({
      searchPlaceholder: "Buscar por usuario, acción o detalle",
      getSearchText: (log) =>
        [log.user_email, log.detail, actionMeta(log.action).label].join(" "),
      date: { label: "Fecha", getDate: (log) => log.created_at },
      facets: [
        {
          key: "entidad",
          label: "Entidad",
          getValues: (log) => log.entity,
          labelOf: (value) => ENTITY_LABELS[value] ?? value,
        },
        {
          key: "accion",
          label: "Acción",
          getValues: (log) => log.action,
          labelOf: (value) => actionMeta(value).label,
        },
        {
          key: "subcuenta",
          label: "Subcuenta",
          getValues: (log) => log.agency_id ?? "none",
          labelOf: (id) =>
            id === "none"
              ? "Red (global)"
              : (agencies.find((agency) => agency.id === id)?.name ?? "—"),
        },
      ],
    }),
    [agencies],
  );
  const filters = useTableFilters(logs, filterConfig);
  const filtered = filters.filtered;

  const { sorted, sortKey, direction, toggle } = useSortable(filtered, {
    date: (log) => log.created_at,
    user: (log) => log.user_email.toLowerCase(),
    action: (log) => actionMeta(log.action).label.toLowerCase(),
  });

  const pagination = usePagination(sorted, {
    resetKey: `${sortKey}:${direction}`,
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

      <TableFilters filters={filters} label="registros de auditoría" />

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
              illustration={filters.isFiltering ? "search" : "document"}
              title={
                filters.isFiltering
                  ? "Sin resultados"
                  : "Sin registros de auditoría"
              }
              hint={
                filters.isFiltering
                  ? "Ninguna acción coincide con el filtro."
                  : "Las acciones críticas (altas, cambios de estado, validaciones) aparecerán aquí."
              }
            />
          ) : (
            <>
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
                    <TableHead
                      aria-sort={ariaSort("action", sortKey, direction)}
                    >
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
                  {pagination.rows.map((log) => {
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
              <TablePagination
                pagination={pagination}
                label="registros de auditoría"
              />
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
