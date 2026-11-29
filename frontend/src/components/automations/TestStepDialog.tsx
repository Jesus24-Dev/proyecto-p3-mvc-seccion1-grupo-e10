import { useMemo, useState } from "react";
import { FlaskConical, Loader2, Search } from "lucide-react";
import { automationsApi } from "@/api";
import { Badge } from "@/components/ui/badge";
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
import { Label } from "@/components/ui/label";
import { STEP_META, type StepData } from "@/lib/automationSteps";
import { cn } from "@/lib/utils";
import type { StepTestResult, UserInformation } from "@/types";

// Pasos que no cambian nada fuera del flujo: no necesitan el aviso de efectos.
const NO_SIDE_EFFECTS = new Set(["wait", "condition", "switch"]);

const RESULT_BADGE: Record<
  StepTestResult["result"],
  { label: string; variant: "destructive" | "secondary"; className?: string }
> = {
  OK: {
    label: "Correcto",
    variant: "secondary",
    className: "bg-success text-success-foreground",
  },
  ERROR: { label: "Error", variant: "destructive" },
  INFO: { label: "Informativo", variant: "secondary" },
};

const fullName = (contact: UserInformation) =>
  `${contact.first_name} ${contact.last_name}`.trim() || "Sin nombre";

type TestStepDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  automationId: string;
  step: { id: string; data: StepData } | null;
  /** Contactos del alcance de la automatización (ya acotados por subcuenta). */
  contacts: UserInformation[];
  /** Id del usuario con sesión: su ficha de contacto comparte su correo. */
  currentUserId: string | undefined;
  /** Guarda los cambios pendientes del editor; devuelve un error o null. */
  flushSave: () => Promise<string | null>;
  /** Avisa del resultado para pintar el anillo de estado del nodo. */
  onResult: (nodeId: string, result: StepTestResult["result"]) => void;
};

/**
 * "Probar este paso": ejecuta solo un nodo contra un contacto de prueba, con la
 * versión guardada del flujo. Los efectos del paso ocurren de verdad.
 */
export function TestStepDialog({
  open,
  onOpenChange,
  automationId,
  step,
  contacts,
  currentUserId,
  flushSave,
  onResult,
}: TestStepDialogProps) {
  const ownContactId = useMemo(
    () => contacts.find((contact) => contact.user_id === currentUserId)?.id ?? null,
    [contacts, currentUserId],
  );

  const [query, setQuery] = useState("");
  // Preselecciona el contacto cuyo correo es el del usuario (Resend en modo de
  // prueba solo entrega a él). El editor monta el diálogo de nuevo en cada paso.
  const [contactId, setContactId] = useState<string | null>(ownContactId);
  const [running, setRunning] = useState(false);
  const [outcome, setOutcome] = useState<StepTestResult | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return contacts;
    }
    return contacts.filter((contact) =>
      `${fullName(contact)} ${contact.phone} ${contact.document_id}`
        .toLowerCase()
        .includes(needle),
    );
  }, [contacts, query]);

  if (!step) {
    return null;
  }
  const meta = STEP_META[step.data.kind];
  const hasSideEffects = !NO_SIDE_EFFECTS.has(step.data.kind);
  const isEmail = step.data.kind === "send_email";

  async function run() {
    if (!step || !contactId) {
      return;
    }
    setRunning(true);
    setOutcome(null);
    setFailure(null);
    try {
      // La prueba usa la versión guardada: primero guarda los cambios pendientes.
      const saveError = await flushSave();
      if (saveError) {
        setFailure(`No se pudo guardar antes de probar: ${saveError}`);
        return;
      }
      const result = await automationsApi.testStep(automationId, step.id, contactId);
      setOutcome(result);
      onResult(step.id, result.result);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "No se pudo probar el paso.");
      onResult(step.id, "ERROR");
    } finally {
      setRunning(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Probar este paso</DialogTitle>
          <DialogDescription>
            Ejecuta solo «{step.data.label?.trim() || meta.label}» una vez con el
            contacto que elijas. No inscribe al contacto ni sigue el flujo. Los
            cambios sin guardar se guardan antes de probar.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          <Label htmlFor="test-step-search">Contacto de prueba</Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="test-step-search"
              className="pl-8"
              placeholder="Buscar por nombre, teléfono o documento"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
            />
          </div>
          <ul
            role="listbox"
            aria-label="Contactos"
            className="max-h-44 overflow-y-auto rounded-lg border p-1"
          >
            {filtered.length === 0 && (
              <li className="px-2 py-3 text-center text-xs text-muted-foreground">
                Sin contactos que coincidan.
              </li>
            )}
            {filtered.map((contact) => {
              const selected = contact.id === contactId;
              return (
                <li
                  key={contact.id}
                  role="option"
                  aria-selected={selected}
                  tabIndex={0}
                  onClick={() => setContactId(contact.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setContactId(contact.id);
                    }
                  }}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                    selected ? "bg-primary/10 font-medium" : "hover:bg-muted",
                  )}
                >
                  <span className="truncate">{fullName(contact)}</span>
                  {contact.id === ownContactId && (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      Tu correo
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {isEmail && (
            <p className="text-xs text-muted-foreground">
              Resend en modo de prueba solo entrega al correo del dueño de la cuenta.
            </p>
          )}
        </div>

        {hasSideEffects && (
          <p
            className="rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
            role="note"
          >
            Este paso tiene efectos reales: se ejecutará de verdad sobre el
            contacto elegido.
          </p>
        )}

        {failure && (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
            {failure}
          </p>
        )}

        {outcome && (
          <div className="grid gap-2" aria-live="polite" data-testid="step-test-result">
            <div className="flex items-start gap-2">
              <Badge
                variant={RESULT_BADGE[outcome.result].variant}
                className={RESULT_BADGE[outcome.result].className}
              >
                {RESULT_BADGE[outcome.result].label}
              </Badge>
              <p className="min-w-0 text-sm break-words">{outcome.detail}</p>
            </div>
            {outcome.preview && (
              <div className="grid gap-1">
                <p className="text-xs text-muted-foreground">
                  Asunto: <span className="font-medium text-foreground">{outcome.preview.subject}</span>
                </p>
                <iframe
                  title="Vista previa del correo"
                  sandbox=""
                  srcDoc={outcome.preview.html}
                  className="h-72 w-full rounded-lg border bg-white"
                />
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
          <Button onClick={() => void run()} disabled={running || !contactId}>
            {running ? (
              <Loader2 data-icon="inline-start" className="animate-spin" aria-hidden="true" />
            ) : (
              <FlaskConical data-icon="inline-start" aria-hidden="true" />
            )}
            {running ? "Ejecutando…" : "Ejecutar paso"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
