import { useState } from "react";
import { CircleHelp, CircleCheck, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TOURS, WELCOME_TOUR_ID } from "@/lib/tours/registry";

type HelpMenuProps = {
  done: Record<string, boolean>;
  onStart: (tourId: string) => void;
};

/** ¿El rol actual ve la sección de este recorrido en el menú lateral? */
function isAvailable(requires: string | undefined) {
  if (!requires) return true;
  const sidebar = document.querySelector('[data-tour="sidebar"]');
  // Sin menú lateral visible (móvil) no se puede saber: se deja disponible.
  if (!sidebar || sidebar.getClientRects().length === 0) return true;
  return document.querySelector(`[data-tour="${requires}"]`) !== null;
}

export function HelpMenu({ done, onStart }: HelpMenuProps) {
  const [unavailable, setUnavailable] = useState<Set<string>>(new Set());

  function handleOpenChange(open: boolean) {
    if (!open) return;
    setUnavailable(
      new Set(TOURS.filter((tour) => !isAvailable(tour.requires)).map((t) => t.id)),
    );
  }

  function start(id: string) {
    // Deja que el menú cierre y devuelva el foco antes de resaltar elementos.
    window.setTimeout(() => onStart(id), 180);
  }

  return (
    <DropdownMenu onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            data-tour="tour-button"
            title="Centro de ayuda"
            aria-label="Centro de ayuda"
          >
            <CircleHelp aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Centro de ayuda</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuItem
          className="items-start gap-2 py-2"
          onClick={() => start(WELCOME_TOUR_ID)}
        >
          <TourRow
            title="Repetir bienvenida"
            summary="¿Qué es Dr Logistics? Un vistazo al panel."
            minutes={TOURS[0].minutes}
            done={Boolean(done[WELCOME_TOUR_ID])}
          />
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Recorridos por tarea</DropdownMenuLabel>
          {TOURS.filter((tour) => tour.id !== WELCOME_TOUR_ID).map((tour) => (
            <DropdownMenuItem
              key={tour.id}
              className="items-start gap-2 py-2"
              disabled={unavailable.has(tour.id)}
              onClick={() => start(tour.id)}
            >
              <TourRow
                title={tour.title}
                summary={
                  unavailable.has(tour.id)
                    ? "No disponible con tu rol."
                    : tour.summary
                }
                minutes={tour.minutes}
                done={Boolean(done[tour.id])}
              />
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TourRow({
  title,
  summary,
  minutes,
  done,
}: {
  title: string;
  summary: string;
  minutes: number;
  done: boolean;
}) {
  return (
    <>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="font-medium">{title}</span>
        <span className="text-xs font-normal text-muted-foreground">
          {summary}
        </span>
        <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-normal text-muted-foreground">
          <Clock className="size-3" aria-hidden="true" />
          {minutes} min
        </span>
      </span>
      {done && (
        <CircleCheck
          className="mt-0.5 size-4 text-emerald-700 dark:text-emerald-400"
          aria-label="Completado"
        />
      )}
    </>
  );
}
