import { useMemo } from "react";
import { TablePagination } from "@/components/shared/TablePagination";
import { usePagination } from "@/hooks/usePagination";
import { Link } from "react-router-dom";
import { CheckCircle2, Mail, MinusCircle, XCircle } from "lucide-react";
import { automationsApi, contactsApi } from "@/api";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { TableFilters } from "@/components/shared/TableFilters";
import {
  useTableFilters,
  type TableFiltersConfig,
} from "@/hooks/useTableFilters";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { usePageData } from "@/hooks/usePageData";
import { cn } from "@/lib/utils";
import type { AutomationEventResult } from "@/types";

type SentEmail = {
  id: string;
  contactId: string | null;
  contactName: string;
  automationId: string;
  automationName: string;
  result: AutomationEventResult;
  detail: string;
  at: string;
};

const RESULT_META: Record<
  AutomationEventResult,
  { label: string; icon: typeof CheckCircle2; className: string }
> = {
  OK: { label: "Enviado", icon: CheckCircle2, className: "text-emerald-600" },
  ERROR: { label: "Falló", icon: XCircle, className: "text-destructive" },
  INFO: {
    label: "Omitido",
    icon: MinusCircle,
    className: "text-muted-foreground",
  },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("es", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Registro de correos enviados por las automatizaciones (solo correo).
export function ConversationsPage() {
  const { data, isLoading, error } = usePageData(async () => {
    const [contacts, automations] = await Promise.all([
      contactsApi.list(),
      automationsApi.list(),
    ]);
    const runLists = await Promise.all(
      automations.map((automation) =>
        automationsApi.runs(automation.id).catch(() => []),
      ),
    );
    const emails: SentEmail[] = [];
    automations.forEach((automation, index) => {
      for (const run of runLists[index] ?? []) {
        for (const event of run.events) {
          if (event.kind !== "send_email") continue;
          emails.push({
            id: event.id,
            contactId: run.contact_id,
            contactName: run.contact_name,
            automationId: automation.id,
            automationName: automation.name,
            result: event.result,
            detail: event.detail,
            at: event.created_at,
          });
        }
      }
    });
    emails.sort((a, b) => b.at.localeCompare(a.at));
    return { contacts, emails };
  });
  const contacts = data?.contacts ?? [];
  const emails = useMemo(() => data?.emails ?? [], [data]);

  const filterConfig = useMemo<TableFiltersConfig<SentEmail>>(
    () => ({
      searchPlaceholder: "Buscar por contacto o automatización",
      getSearchText: (email) =>
        `${email.contactName} ${email.automationName} ${email.detail}`,
      date: { label: "Fecha", getDate: (email) => email.at },
      facets: [
        {
          key: "contacto",
          label: "Contacto",
          getValues: (email) => email.contactId,
          labelOf: (id) => {
            const contact = contacts.find((item) => item.id === id);
            return contact
              ? `${contact.first_name} ${contact.last_name}`.trim()
              : "—";
          },
        },
        {
          key: "resultado",
          label: "Resultado",
          getValues: (email) => email.result,
          options: [
            { value: "OK", label: "Enviados" },
            { value: "ERROR", label: "Con error" },
            { value: "INFO", label: "Omitidos" },
          ],
        },
        {
          key: "automatizacion",
          label: "Automatización",
          getValues: (email) => email.automationId,
          labelOf: (id) =>
            emails.find((email) => email.automationId === id)?.automationName ??
            "—",
        },
      ],
    }),
    [contacts, emails],
  );
  const filters = useTableFilters(emails, filterConfig);
  const visible = filters.filtered;
  const pagination = usePagination(visible);

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Correos enviados"
        description="Registro de los correos que enviaron tus automatizaciones a los contactos."
      />

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <TableFilters filters={filters} label="correos" />

      {isLoading ? (
        <div className="grid gap-2">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-16 w-full" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={Mail}
              illustration={filters.isFiltering ? "search" : undefined}
              title={
                filters.isFiltering ? "Sin resultados" : "Sin correos enviados"
              }
              hint={
                filters.isFiltering
                  ? "Ningún correo coincide con los filtros."
                  : "Cuando una automatización envíe un correo, aparecerá aquí."
              }
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="divide-y">
              {pagination.rows.map((email) => {
                const meta = RESULT_META[email.result];
                const Icon = meta.icon;
                return (
                  <div
                    key={email.id}
                    className="flex flex-wrap items-center gap-3 px-4 py-3"
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn("size-5 shrink-0", meta.className)}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {email.contactId ? (
                          <Link
                            to={`/admin/contacts/${email.contactId}`}
                            className="hover:underline"
                          >
                            {email.contactName}
                          </Link>
                        ) : (
                          email.contactName
                        )}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {email.detail}
                      </p>
                    </div>
                    <Link
                      to={`/admin/automations/editor/${email.automationId}`}
                      className="text-xs text-muted-foreground hover:underline"
                    >
                      {email.automationName}
                    </Link>
                    <Badge variant="outline">{meta.label}</Badge>
                    <span className="w-28 text-right text-xs text-muted-foreground">
                      {formatDate(email.at)}
                    </span>
                  </div>
                );
              })}
            </div>
            <TablePagination pagination={pagination} label="correos" />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
