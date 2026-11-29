import { useCallback, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;

export interface PaginationState<T> {
  /** Filas de la página actual. */
  rows: T[];
  /** Total de filas (ya filtradas y ordenadas). */
  total: number;
  page: number;
  pageCount: number;
  size: number;
  /** Posición (base 1) de la primera y última fila visibles; 0 si no hay filas. */
  from: number;
  to: number;
  setPage: (page: number) => void;
  setSize: (size: number) => void;
}

interface PaginationOptions {
  /** Mismo prefijo que useTableFilters cuando hay varias tablas en la página. */
  prefix?: string;
  /** Cuando cambia (orden, pestaña…), vuelve a la página 1. */
  resetKey?: string;
}

/**
 * Pagina en el cliente una lista ya filtrada y ordenada. `page` y `size`
 * viven en la URL; la página se ajusta si el total se reduce.
 */
export function usePagination<T>(
  items: T[],
  { prefix, resetKey = "" }: PaginationOptions = {},
): PaginationState<T> {
  const [params, setParams] = useSearchParams();
  const name = prefix ? `${prefix}_` : "";
  const pageKey = `${name}page`;
  const sizeKey = `${name}size`;

  const rawSize = Number(params.get(sizeKey));
  const size = (PAGE_SIZE_OPTIONS as readonly number[]).includes(rawSize)
    ? rawSize
    : DEFAULT_PAGE_SIZE;
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  const rawPage = Math.floor(Number(params.get(pageKey)));
  const page = Math.min(
    Math.max(Number.isFinite(rawPage) ? rawPage : 1, 1),
    pageCount,
  );

  const update = useCallback(
    (mutate: (next: URLSearchParams) => void) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          mutate(next);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const setPage = useCallback(
    (value: number) =>
      update((next) => {
        if (value <= 1) next.delete(pageKey);
        else next.set(pageKey, String(value));
      }),
    [update, pageKey],
  );

  const setSize = useCallback(
    (value: number) =>
      update((next) => {
        next.delete(pageKey);
        if (value === DEFAULT_PAGE_SIZE) next.delete(sizeKey);
        else next.set(sizeKey, String(value));
      }),
    [update, pageKey, sizeKey],
  );

  // Orden o pestaña distintos: de vuelta a la página 1.
  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (lastReset.current === resetKey) return;
    lastReset.current = resetKey;
    update((next) => next.delete(pageKey));
  }, [resetKey, update, pageKey]);

  const rows = useMemo(
    () => items.slice((page - 1) * size, page * size),
    [items, page, size],
  );

  return {
    rows,
    total,
    page,
    pageCount,
    size,
    from: total === 0 ? 0 : (page - 1) * size + 1,
    to: Math.min(page * size, total),
    setPage,
    setSize,
  };
}
