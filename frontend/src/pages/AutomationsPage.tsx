import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  Building2,
  Folder,
  FolderInput,
  FolderPlus,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  Workflow,
  Zap,
} from "lucide-react";
import { agenciesApi, automationsApi } from "@/api";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { useMutationHandler, usePageData } from "@/hooks/usePageData";
import {
  STEP_META,
  TRIGGER_OPTIONS,
  type StepData,
} from "@/lib/automationSteps";
import { TableFilters } from "@/components/shared/TableFilters";
import { useTableFilters, type TableFiltersConfig } from "@/hooks/useTableFilters";
import { cn } from "@/lib/utils";
import type { Automation } from "@/types";

const NO_FOLDER = "__sin_carpeta__";

// Carpetas creadas por el usuario (persisten aunque aún no tengan flujos).
const FOLDERS_STORAGE_KEY = "dr-logistics-automation-folders";

function loadCustomFolders(): string[] {
  try {
    const raw = window.localStorage.getItem(FOLDERS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function saveCustomFolders(folders: string[]): void {
  try {
    window.localStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(folders));
  } catch {
    // El almacenamiento local puede no estar disponible.
  }
}

function folderOf(automation: Automation): string {
  return (automation.folder ?? "").trim();
}

function triggerOf(automation: Automation): string {
  const node = automation.definition.nodes.find(
    (item) => (item.data as StepData | undefined)?.kind === "trigger",
  );
  return (node?.data as StepData | undefined)?.trigger ?? "";
}

function stepSummary(automation: Automation): string {
  const kinds = automation.definition.nodes
    .map((node) => (node.data as StepData | undefined)?.kind)
    .filter((kind): kind is StepData["kind"] => Boolean(kind))
    .map((kind) => STEP_META[kind].label);

  return kinds.length > 0 ? kinds.join(" → ") : "Flujo vacío";
}

export function AutomationsPage() {
  const navigate = useNavigate();
  const { data, isLoading, error, reload } = usePageData(() =>
    Promise.all([automationsApi.list(), agenciesApi.list()]),
  );
  const [automations, agencies] = data ?? [[], []];
  const runMutation = useMutationHandler();

  // Nombre de la agencia (subcuenta) dueña de cada flujo, para etiquetarlo.
  const agencyNameById = useMemo(
    () => new Map(agencies.map((agency) => [agency.id, agency.name])),
    [agencies],
  );

  const [automationToDelete, setAutomationToDelete] =
    useState<Automation | null>(null);
  const [customFolders, setCustomFolders] = useState<string[]>(
    loadCustomFolders,
  );
  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [folderDraft, setFolderDraft] = useState("");

  const allAutomations = useMemo(() => automations ?? [], [automations]);
  const filterConfig = useMemo<TableFiltersConfig<Automation>>(
    () => ({
      searchPlaceholder: "Buscar automatización",
      getSearchText: (automation) =>
        [automation.name, automation.description, stepSummary(automation)].join(
          " ",
        ),
      facets: [
        {
          key: "carpeta",
          label: "Carpeta",
          getValues: (automation) => folderOf(automation) || "none",
          labelOf: (value) => (value === "none" ? "Sin carpeta" : value),
        },
        {
          key: "estado",
          label: "Estado",
          getValues: (automation) => (automation.is_active ? "activa" : "pausada"),
          options: [
            { value: "activa", label: "Activa" },
            { value: "pausada", label: "Pausada" },
          ],
        },
        {
          key: "disparador",
          label: "Disparador",
          getValues: (automation) => triggerOf(automation) || "none",
          labelOf: (value) =>
            TRIGGER_OPTIONS.find((option) => option.value === value)?.label ??
            "Sin disparador",
        },
      ],
    }),
    [],
  );
  const filters = useTableFilters(allAutomations, filterConfig);

  const folderGroups = useMemo(() => {
    const groups = new Map<string, Automation[]>();

    // Siembra las carpetas creadas por el usuario (aunque estén vacías).
    // Con filtros activos solo se muestran carpetas con resultados.
    if (!filters.isFiltering) {
      for (const folder of customFolders) {
        groups.set(folder, []);
      }
    }

    for (const automation of filters.filtered) {
      const key = folderOf(automation);
      const bucket = groups.get(key);
      if (bucket) {
        bucket.push(automation);
      } else {
        groups.set(key, [automation]);
      }
    }

    return Array.from(groups.entries()).sort(([first], [second]) => {
      if (!first) {
        return 1;
      }
      if (!second) {
        return -1;
      }
      return first.localeCompare(second, "es");
    });
  }, [filters.filtered, filters.isFiltering, customFolders]);

  function createFolder(event: FormEvent) {
    event.preventDefault();
    const name = folderDraft.trim();
    if (!name) {
      return;
    }
    setCustomFolders((current) => {
      const next = current.includes(name) ? current : [...current, name];
      saveCustomFolders(next);
      return next;
    });
    setFolderDraft("");
    setFolderDialogOpen(false);
  }

  // Solo se pueden quitar carpetas propias que estén vacías (sin flujos).
  function removeEmptyFolder(name: string) {
    setCustomFolders((current) => {
      const next = current.filter((folder) => folder !== name);
      saveCustomFolders(next);
      return next;
    });
  }

  // Nombres de carpetas disponibles para el menú "Mover a carpeta".
  const folderNames = useMemo(
    () =>
      [
        ...new Set([...customFolders, ...allAutomations.map(folderOf)]),
      ]
        .filter((name) => name.length > 0)
        .sort((a, b) => a.localeCompare(b, "es")),
    [customFolders, allAutomations],
  );

  async function handleToggleActive(automation: Automation) {
    const nextActive = !automation.is_active;
    const payload = {
      name: automation.name,
      description: automation.description,
      folder: folderOf(automation),
      is_active: nextActive,
      definition: automation.definition,
    };

    const failure = await runMutation(async () => {
      await automationsApi.update(automation.id, payload);
    });

    if (failure) {
      toast.error("No se pudo cambiar el estado", { description: failure });
      return;
    }

    toast.success(
      nextActive ? "Automatización activada" : "Automatización pausada",
      {
        description: nextActive
          ? "Sus disparadores ya inscriben contactos."
          : "Dejará de inscribir contactos automáticamente.",
      },
    );
    void reload();
  }

  // Mueve un flujo a otra carpeta ("" = Sin carpeta) actualizando su campo.
  async function moveAutomation(automation: Automation, folder: string) {
    if (folderOf(automation) === folder) {
      return;
    }
    const failure = await runMutation(async () => {
      await automationsApi.update(automation.id, {
        name: automation.name,
        description: automation.description,
        folder,
        is_active: automation.is_active,
        definition: automation.definition,
      });
    });
    if (failure) {
      toast.error("No se pudo mover", { description: failure });
      return;
    }
    toast.success(folder ? `Movida a "${folder}"` : "Movida a Sin carpeta");
    void reload();
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) {
      return;
    }
    const automation = (automations ?? []).find(
      (item) => item.id === active.id,
    );
    if (!automation) {
      return;
    }
    // El id del destino es `folder:<nombre>` (vacío = Sin carpeta).
    const target = String(over.id).replace(/^folder:/, "");
    void moveAutomation(automation, target);
  }

  async function handleDelete() {
    if (!automationToDelete) {
      return;
    }

    const name = automationToDelete.name;
    const failure = await runMutation(() =>
      automationsApi.remove(automationToDelete.id),
    );
    setAutomationToDelete(null);
    if (failure) {
      toast.error("No se pudo eliminar", { description: failure });
    } else {
      toast.success("Automatización eliminada", {
        description: `Se eliminó "${name}".`,
      });
    }
    void reload();
  }

  return (
    <>
      <PageHeader
        title="Automatizaciones"
        description="Flujos que reaccionan a eventos de la red: esperas, correos y etiquetas."
      >
        <Button variant="outline" onClick={() => setFolderDialogOpen(true)}>
          <FolderPlus data-icon="inline-start" aria-hidden="true" />
          Nueva carpeta
        </Button>
        <Button
          nativeButton={false}
          data-tour="automations-new"
          render={<Link to="/admin/automations/editor/new" />}
        >
          <Plus data-icon="inline-start" aria-hidden="true" />
          Nueva automatización
        </Button>
      </PageHeader>

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {isLoading ? (
        <div className="grid gap-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      ) : (automations ?? []).length === 0 && customFolders.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={Workflow}
              illustration="flow"
              title="Aún no hay automatizaciones"
              hint="Crea tu primer flujo: elige un disparador y encadena esperas, mensajes y etiquetas."
              action={
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={<Link to="/admin/automations/editor/new" />}
                >
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Nueva automatización
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <>
        <TableFilters filters={filters} label="automatizaciones" />
        {filters.filtered.length === 0 && filters.isFiltering ? (
          <Card>
            <CardContent>
              <EmptyState
                icon={Workflow}
                illustration="search"
                title="Sin resultados"
                hint="Ninguna automatización coincide con los filtros."
              />
            </CardContent>
          </Card>
        ) : (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="grid gap-6">
            {folderGroups.map(([folderName, group]) => (
              <FolderSection
                key={folderName || NO_FOLDER}
                folderName={folderName}
                canRemove={
                  Boolean(folderName) &&
                  group.length === 0 &&
                  customFolders.includes(folderName)
                }
                onRemove={() => removeEmptyFolder(folderName)}
              >
                {group.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                    Carpeta vacía. Arrastra un flujo aquí o usa "Nueva aquí".
                  </p>
                ) : (
                  <div className="grid gap-4">
                    {group.map((automation) => (
                      <AutomationRow
                        key={automation.id}
                        automation={automation}
                        agencyName={
                          automation.agency_id
                            ? agencyNameById.get(automation.agency_id) ?? null
                            : null
                        }
                        folderNames={folderNames}
                        currentFolder={folderName}
                        onToggleActive={() => void handleToggleActive(automation)}
                        onEdit={() =>
                          navigate(`/admin/automations/editor/${automation.id}`)
                        }
                        onDelete={() => setAutomationToDelete(automation)}
                        onMove={(folder) => void moveAutomation(automation, folder)}
                      />
                    ))}
                  </div>
                )}
              </FolderSection>
            ))}
          </div>
        </DndContext>
        )}
        </>
      )}

      <AlertDialog
        open={Boolean(automationToDelete)}
        onOpenChange={(open) => !open && setAutomationToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar esta automatización?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará "{automationToDelete?.name}" y su flujo. Esta acción
              no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => void handleDelete()}
            >
              Eliminar automatización
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={folderDialogOpen} onOpenChange={setFolderDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <form onSubmit={createFolder} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Nueva carpeta</DialogTitle>
              <DialogDescription>
                Agrupa tus automatizaciones. La carpeta aparece aunque aún no
                tenga flujos.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor="folder-name">Nombre de la carpeta</Label>
              <Input
                id="folder-name"
                value={folderDraft}
                onChange={(event) => setFolderDraft(event.target.value)}
                placeholder="p. ej. Onboarding"
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFolderDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={!folderDraft.trim()}>
                Crear carpeta
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Sección de carpeta: zona donde se pueden soltar flujos (droppable).
function FolderSection({
  folderName,
  canRemove,
  onRemove,
  children,
}: {
  folderName: string;
  canRemove: boolean;
  onRemove: () => void;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `folder:${folderName}` });
  return (
    <section
      ref={setNodeRef}
      className={cn(
        "-m-2 grid gap-3 rounded-xl p-2 transition-colors",
        isOver && "bg-primary/5 ring-2 ring-primary/30",
      )}
    >
      <div className="flex items-center gap-2">
        <h2 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Folder className="size-4" aria-hidden="true" />
          {folderName || "Sin carpeta"}
        </h2>
        {folderName && (
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={
              <Link
                to={`/admin/automations/editor/new?folder=${encodeURIComponent(folderName)}`}
              />
            }
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            Nueva aquí
          </Button>
        )}
        {canRemove && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            aria-label={`Eliminar carpeta ${folderName}`}
            onClick={onRemove}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        )}
      </div>
      {children}
    </section>
  );
}

// Fila de automatización: arrastrable por el asa + menú "Mover a carpeta".
function AutomationRow({
  automation,
  agencyName,
  folderNames,
  currentFolder,
  onToggleActive,
  onEdit,
  onDelete,
  onMove,
}: {
  automation: Automation;
  agencyName: string | null;
  folderNames: string[];
  currentFolder: string;
  onToggleActive: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (folder: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: automation.id });
  // Otras carpetas a las que se puede mover (excluye la actual).
  const targets = folderNames.filter((name) => name !== currentFolder);
  const active = automation.is_active;

  return (
    <Card
      ref={setNodeRef}
      data-tour="automation-row"
      data-automation-id={automation.id}
      style={
        transform
          ? { transform: CSS.Translate.toString(transform), zIndex: 10 }
          : undefined
      }
      className={cn(
        "relative overflow-hidden py-4 transition-colors",
        // Los flujos activos destacan con el acento primario de la subcuenta:
        // borde teñido y una franja lateral.
        active
          ? "border-primary/40 before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-primary before:content-['']"
          : "opacity-95",
        isDragging && "opacity-70 shadow-lg",
      )}
    >
      <CardContent className="flex flex-wrap items-center gap-4 px-5">
        <button
          type="button"
          className="flex cursor-grab items-center text-muted-foreground hover:text-foreground active:cursor-grabbing"
          aria-label={`Mover ${automation.name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" aria-hidden="true" />
        </button>
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors",
            active
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground",
          )}
        >
          <Zap className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{automation.name}</p>
            <Badge
              className={
                active
                  ? "bg-primary/15 text-primary"
                  : "bg-muted text-muted-foreground"
              }
            >
              {active ? "Activa" : "Pausada"}
            </Badge>
            {agencyName && (
              <Badge className="gap-1 bg-muted font-normal text-muted-foreground">
                <Building2 className="size-3" aria-hidden="true" />
                {agencyName}
              </Badge>
            )}
          </div>
          <p className="truncate text-sm text-muted-foreground">
            {stepSummary(automation)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground select-none">
            <Switch
              checked={active}
              onCheckedChange={onToggleActive}
              aria-label={active ? `Pausar ${automation.name}` : `Activar ${automation.name}`}
            />
            <span className="hidden sm:inline">{active ? "Activa" : "Pausada"}</span>
          </label>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Mover ${automation.name} a otra carpeta`}
                >
                  <FolderInput aria-hidden="true" />
                </Button>
              }
            />
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Mover a carpeta</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {currentFolder && (
                <DropdownMenuItem onClick={() => onMove("")}>
                  Sin carpeta
                </DropdownMenuItem>
              )}
              {targets.length === 0 && !currentFolder ? (
                <DropdownMenuItem disabled>
                  No hay otras carpetas
                </DropdownMenuItem>
              ) : (
                targets.map((name) => (
                  <DropdownMenuItem key={name} onClick={() => onMove(name)}>
                    {name}
                  </DropdownMenuItem>
                ))
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Editar ${automation.name}`}
            onClick={onEdit}
          >
            <Pencil aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            aria-label={`Eliminar ${automation.name}`}
            onClick={onDelete}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
