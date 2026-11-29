import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Mail, MinusCircle, Search, XCircle } from "lucide-react";
import { automationsApi, contactsApi } from "@/api";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

  const [searchParams, setSearchParams] = useSearchParams();
  // Filtro por contacto; se puede fijar por URL (?contact=<id>).
  const [contactFilter, setContactFilter] = useState<string>(
    () => searchParams.get("contact") ?? "all",
  );
  const [resultFilter, setResultFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  function changeContact(value: string) {
    setContactFilter(value);
    const next = new URLSearchParams(searchParams);
    if (value === "all") next.delete("contact");
    else next.set("contact", value);
    setSearchParams(next, { replace: true });
  }

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return emails.filter((email) => {
      if (contactFilter !== "all" && email.contactId !== contactFilter) {
        return false;
      }
      if (resultFilter !== "all" && email.result !== resultFilter) return false;
      if (!query) return true;
      return (
        email.contactName.toLowerCase().includes(query) ||
        email.automationName.toLowerCase().includes(query) ||
        email.detail.toLowerCase().includes(query)
      );
    });
  }, [emails, contactFilter, resultFilter, search]);

  const contactItems = [
    { value: "all", label: "Todos los contactos" },
    ...contacts.map((contact) => ({
      value: contact.id,
      label: `${contact.first_name} ${contact.last_name}`.trim(),
    })),
  ];
  const resultItems = [
    { value: "all", label: "Todos los resultados" },
    { value: "OK", label: "Enviados" },
    { value: "ERROR", label: "Con error" },
    { value: "INFO", label: "Omitidos" },
  ];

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

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label="Buscar correos"
            placeholder="Buscar por contacto o automatización"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-8"
          />
        </div>
        <Select
          items={contactItems}
          value={contactFilter}
          onValueChange={(value) => changeContact(value as string)}
        >
          <SelectTrigger aria-label="Filtrar por contacto" className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {contactItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          items={resultItems}
          value={resultFilter}
          onValueChange={(value) => setResultFilter(value as string)}
        >
          <SelectTrigger aria-label="Filtrar por resultado" className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {resultItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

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
              title="Sin correos enviados"
              hint="Cuando una automatización envíe un correo, aparecerá aquí."
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {visible.map((email) => {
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
          </CardContent>
        </Card>
      )}
    </div>
  );
}
