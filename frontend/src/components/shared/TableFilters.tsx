import { CalendarDays, ChevronDown, Search, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { TableFiltersState } from "@/hooks/useTableFilters";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type TableFiltersProps<T> = {
  filters: TableFiltersState<T>;
  /** Nombre de la tabla para los textos accesibles (p. ej. "envíos"). */
  label?: string;
  className?: string;
};

/**
 * Barra de filtros única para las tablas: búsqueda, categorías con conteo,
 * rango de fechas, chips removibles y contador de resultados.
 */
export function TableFilters<T>({
  filters,
  label = "registros",
  className,
}: TableFiltersProps<T>) {
  const { config, facets, search, from, to } = filters;
  const hasRange = from !== "" || to !== "";
  const chips = [
    ...facets.flatMap((facet) =>
      facet.selected.map((value) => ({
        id: `${facet.key}:${value}`,
        text: `${facet.label}: ${
          facet.options.find((option) => option.value === value)?.label ?? value
        }`,
        remove: () => filters.toggleFacet(facet.key, value),
      })),
    ),
    ...(hasRange
      ? [
          {
            id: "range",
            text: `${config.date?.label ?? "Fecha"}: ${
              from ? formatDate(`${from}T00:00:00`) : "…"
            } – ${to ? formatDate(`${to}T00:00:00`) : "…"}`,
            remove: () => filters.setRange("", ""),
          },
        ]
      : []),
  ];

  return (
    <div className={cn("mb-4 grid gap-2", className)} data-testid="table-filters">
      <div className="flex flex-wrap items-center gap-2">
        {config.getSearchText && (
          <div className="relative w-full sm:w-72">
            <Search
              className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => filters.setSearch(event.target.value)}
              placeholder={config.searchPlaceholder ?? "Buscar"}
              aria-label={`Buscar ${label}`}
              className="h-9 pl-9"
            />
          </div>
        )}

        {facets.map((facet) => (
          <Popover key={facet.key}>
            <PopoverTrigger
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "h-9 gap-1.5",
                facet.selected.length > 0 && "border-primary/50 bg-primary/5",
              )}
            >
              {facet.label}
              {facet.selected.length > 0 && (
                <span className="rounded-full bg-primary px-1.5 text-[11px] leading-4 font-semibold text-primary-foreground tabular-nums">
                  {facet.selected.length}
                </span>
              )}
              <ChevronDown className="size-3.5 opacity-60" aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 gap-1 p-1.5">
              <div className="max-h-64 overflow-y-auto">
                {facet.options.length === 0 && (
                  <p className="px-2 py-1.5 text-sm text-muted-foreground">
                    Sin opciones.
                  </p>
                )}
                {facet.options.map((option) => {
                  const checked = facet.selected.includes(option.value);
                  return (
                    <label
                      key={option.value}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => filters.toggleFacet(facet.key, option.value)}
                        className="size-4 accent-primary"
                      />
                      <span className="min-w-0 flex-1 truncate">{option.label}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {option.count}
                      </span>
                    </label>
                  );
                })}
              </div>
              {facet.selected.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="justify-start"
                  onClick={() => filters.clearFacet(facet.key)}
                >
                  Limpiar
                </Button>
              )}
            </PopoverContent>
          </Popover>
        ))}

        {config.date && (
          <Popover>
            <PopoverTrigger
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "h-9 gap-1.5",
                hasRange && "border-primary/50 bg-primary/5",
              )}
            >
              <CalendarDays className="size-3.5" aria-hidden="true" />
              {config.date.label ?? "Fecha"}
              <ChevronDown className="size-3.5 opacity-60" aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 gap-2 p-3">
              <div className="grid gap-1">
                <Label htmlFor="tf-from" className="text-xs text-muted-foreground">
                  Desde
                </Label>
                <Input
                  id="tf-from"
                  type="date"
                  value={from}
                  max={to || undefined}
                  onChange={(event) => filters.setRange(event.target.value, to)}
                  className="h-9"
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="tf-to" className="text-xs text-muted-foreground">
                  Hasta
                </Label>
                <Input
                  id="tf-to"
                  type="date"
                  value={to}
                  min={from || undefined}
                  onChange={(event) => filters.setRange(from, event.target.value)}
                  className="h-9"
                />
              </div>
              {hasRange && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="justify-start"
                  onClick={() => filters.setRange("", "")}
                >
                  Limpiar
                </Button>
              )}
            </PopoverContent>
          </Popover>
        )}

        {filters.isFiltering && (
          <Button variant="ghost" size="sm" className="h-9" onClick={filters.clearAll}>
            <X data-icon="inline-start" aria-hidden="true" />
            Limpiar filtros
          </Button>
        )}

        <span
          className="text-xs text-muted-foreground tabular-nums sm:ms-auto"
          aria-live="polite"
          data-testid="filter-count"
        >
          {filters.filtered.length} de {filters.total}
        </span>
      </div>

      {chips.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Filtros activos">
          {chips.map((chip) => (
            <li key={chip.id}>
              <button
                type="button"
                onClick={chip.remove}
                aria-label={`Quitar filtro ${chip.text}`}
                className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground outline-none hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {chip.text}
                <X className="size-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
