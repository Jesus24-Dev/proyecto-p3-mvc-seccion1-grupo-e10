import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PAGE_SIZE_OPTIONS, type PaginationState } from "@/hooks/usePagination";
import { cn } from "@/lib/utils";

type TablePaginationProps<T> = {
  pagination: PaginationState<T>;
  /** Nombre de la tabla para los textos accesibles (p. ej. "envíos"). */
  label?: string;
  className?: string;
};

/** Números de página con puntos suspensivos: 1 … 4 5 [6] 7 8 … 20. */
function pageItems(
  page: number,
  count: number,
): (number | "gap-start" | "gap-end")[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const items: (number | "gap-start" | "gap-end")[] = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(count - 1, page + 1);
  if (start > 2) items.push("gap-start");
  for (let n = start; n <= end; n += 1) items.push(n);
  if (end < count - 1) items.push("gap-end");
  items.push(count);
  return items;
}

/**
 * Pie de tabla: "Mostrando 1–25 de 136", tamaño de página y navegación.
 * Los controles se ocultan si todo cabe en una sola página.
 */
export function TablePagination<T>({
  pagination,
  label = "registros",
  className,
}: TablePaginationProps<T>) {
  const { total, page, pageCount, size, from, to } = pagination;
  if (total === 0) return null;
  const single = pageCount <= 1;

  return (
    <nav
      aria-label={`Paginación de ${label}`}
      data-testid="table-pagination"
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t px-4 py-3 text-sm",
        className,
      )}
    >
      <p
        className="text-muted-foreground tabular-nums"
        aria-live="polite"
        data-testid="pagination-count"
      >
        Mostrando {from}–{to} de {total}
      </p>

      {!single && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              Filas por página
            </span>
            <Select
              items={PAGE_SIZE_OPTIONS.map((n) => ({
                value: String(n),
                label: String(n),
              }))}
              value={String(size)}
              onValueChange={(value) => pagination.setSize(Number(value))}
            >
              <SelectTrigger
                size="sm"
                className="w-[4.5rem]"
                aria-label={`Filas por página de ${label}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZE_OPTIONS.map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Primera página"
              disabled={page === 1}
              onClick={() => pagination.setPage(1)}
            >
              <ChevronsLeft aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Página anterior"
              disabled={page === 1}
              onClick={() => pagination.setPage(page - 1)}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <ul className="flex items-center gap-1">
              {pageItems(page, pageCount).map((item) =>
                typeof item === "string" ? (
                  <li
                    key={item}
                    aria-hidden="true"
                    className="w-6 text-center text-muted-foreground select-none"
                  >
                    …
                  </li>
                ) : (
                  <li key={item}>
                    <Button
                      variant={item === page ? "default" : "ghost"}
                      size="icon-sm"
                      className="tabular-nums"
                      aria-label={`Página ${item}`}
                      aria-current={item === page ? "page" : undefined}
                      onClick={() => pagination.setPage(item)}
                    >
                      {item}
                    </Button>
                  </li>
                ),
              )}
            </ul>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Página siguiente"
              disabled={page === pageCount}
              onClick={() => pagination.setPage(page + 1)}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Última página"
              disabled={page === pageCount}
              onClick={() => pagination.setPage(pageCount)}
            >
              <ChevronsRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </nav>
  );
}
