import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";

export interface FacetOption {
  value: string;
  label: string;
}

/** Filtro por categoría (selección múltiple) sobre un campo de la fila. */
export interface FacetDef<T> {
  key: string;
  label: string;
  /** Valor(es) de la fila para esta categoría; vacío = sin valor. */
  getValues: (item: T) => string | string[] | null | undefined;
  /** Opciones fijas (con su orden). Si se omiten se derivan de las filas. */
  options?: FacetOption[];
  /** Etiqueta de un valor derivado (por defecto, el propio valor). */
  labelOf?: (value: string) => string;
}

export interface TableFiltersConfig<T> {
  /** Prefijo de los parámetros de la URL (varias tablas en una página). */
  prefix?: string;
  searchPlaceholder?: string;
  /** Texto buscable de la fila; sin él no hay caja de búsqueda. */
  getSearchText?: (item: T) => string;
  facets?: FacetDef<T>[];
  /** Rango de fechas (Desde/Hasta) sobre un campo de la fila. */
  date?: { label?: string; getDate: (item: T) => string | number | null | undefined };
}

export interface FacetState {
  key: string;
  label: string;
  selected: string[];
  options: (FacetOption & { count: number })[];
}

export interface TableFiltersState<T> {
  config: TableFiltersConfig<T>;
  total: number;
  filtered: T[];
  search: string;
  from: string;
  to: string;
  facets: FacetState[];
  /** Hay alguna búsqueda o filtro activo. */
  isFiltering: boolean;
  setSearch: (value: string) => void;
  toggleFacet: (key: string, value: string) => void;
  clearFacet: (key: string) => void;
  setRange: (from: string, to: string) => void;
  clearAll: () => void;
}

const toArray = (value: string | string[] | null | undefined): string[] =>
  value == null ? [] : Array.isArray(value) ? value : [value];

function timestamp(value: string | number | null | undefined): number | null {
  if (value == null || value === "") return null;
  const ts = typeof value === "number" ? value : new Date(value).getTime();
  return Number.isNaN(ts) ? null : ts;
}

/**
 * Filtra una lista ya cargada por búsqueda, categorías y rango de fechas, y
 * guarda el estado en la URL (enlaces y atrás/adelante conservan los filtros).
 * La configuración debe memorizarse (useMemo) para no recalcular en cada render.
 */
export function useTableFilters<T>(
  items: T[],
  config: TableFiltersConfig<T>,
): TableFiltersState<T> {
  const [params, setParams] = useSearchParams();
  const prefix = config.prefix ? `${config.prefix}_` : "";
  const facetDefs = useMemo(() => config.facets ?? [], [config.facets]);
  const getSearchText = config.getSearchText;
  const getDate = config.date?.getDate;

  const qKey = `${prefix}q`;
  const fromKey = `${prefix}desde`;
  const toKey = `${prefix}hasta`;
  const facetKey = useCallback((key: string) => `${prefix}f_${key}`, [prefix]);

  const search = params.get(qKey) ?? "";
  const from = params.get(fromKey) ?? "";
  const to = params.get(toKey) ?? "";
  const selectedKey = facetDefs
    .map((def) => params.getAll(facetKey(def.key)).join("\u0001"))
    .join("\u0002");

  const selectedByKey = useMemo(() => {
    const map: Record<string, string[]> = {};
    facetDefs.forEach((def, index) => {
      const raw = selectedKey.split("\u0002")[index] ?? "";
      map[def.key] = raw ? raw.split("\u0001") : [];
    });
    return map;
  }, [facetDefs, selectedKey]);

  const { filtered, facets } = useMemo(() => {
    const query = search.trim().toLowerCase();
    const fromTs = from ? new Date(`${from}T00:00:00`).getTime() : null;
    const toTs = to ? new Date(`${to}T23:59:59`).getTime() : null;

    const matchesSearch = (item: T) =>
      !query || !getSearchText || getSearchText(item).toLowerCase().includes(query);
    const matchesDate = (item: T) => {
      if (fromTs === null && toTs === null) return true;
      const ts = getDate ? timestamp(getDate(item)) : null;
      if (ts === null) return false;
      return (fromTs === null || ts >= fromTs) && (toTs === null || ts <= toTs);
    };
    const matchesFacet = (item: T, def: FacetDef<T>) => {
      const selected = selectedByKey[def.key];
      if (!selected || selected.length === 0) return true;
      const values = toArray(def.getValues(item));
      return values.some((value) => selected.includes(value));
    };

    const base = items.filter((item) => matchesSearch(item) && matchesDate(item));
    const filteredItems = base.filter((item) =>
      facetDefs.every((def) => matchesFacet(item, def)),
    );

    const facetStates: FacetState[] = facetDefs.map((def) => {
      // Conteos con el resto de filtros aplicados (no el de la propia categoría).
      const pool = base.filter((item) =>
        facetDefs.every((other) => other.key === def.key || matchesFacet(item, other)),
      );
      const counts = new Map<string, number>();
      for (const item of pool) {
        for (const value of new Set(toArray(def.getValues(item)))) {
          counts.set(value, (counts.get(value) ?? 0) + 1);
        }
      }
      const labelOf = def.labelOf ?? ((value: string) => value);
      let options: FacetOption[];
      if (def.options) {
        options = def.options;
      } else {
        const values = new Set<string>();
        for (const item of items) {
          toArray(def.getValues(item)).forEach((value) => values.add(value));
        }
        options = [...values]
          .map((value) => ({ value, label: labelOf(value) }))
          .sort((a, b) => a.label.localeCompare(b.label, "es"));
      }
      return {
        key: def.key,
        label: def.label,
        selected: selectedByKey[def.key] ?? [],
        options: options.map((option) => ({
          ...option,
          count: counts.get(option.value) ?? 0,
        })),
      };
    });

    return { filtered: filteredItems, facets: facetStates };
  }, [items, search, from, to, selectedByKey, facetDefs, getSearchText, getDate]);

  const update = useCallback(
    (mutate: (next: URLSearchParams) => void, replace: boolean) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          mutate(next);
          next.delete(`${prefix}page`); // otro filtro: vuelve a la página 1
          return next;
        },
        { replace },
      );
    },
    [setParams, prefix],
  );

  const setSearch = useCallback(
    (value: string) =>
      update((next) => {
        if (value) next.set(qKey, value);
        else next.delete(qKey);
      }, true),
    [update, qKey],
  );

  const toggleFacet = useCallback(
    (key: string, value: string) =>
      update((next) => {
        const name = facetKey(key);
        const current = next.getAll(name);
        next.delete(name);
        const updated = current.includes(value)
          ? current.filter((v) => v !== value)
          : [...current, value];
        updated.forEach((v) => next.append(name, v));
      }, false),
    [update, facetKey],
  );

  const clearFacet = useCallback(
    (key: string) => update((next) => next.delete(facetKey(key)), false),
    [update, facetKey],
  );

  const setRange = useCallback(
    (nextFrom: string, nextTo: string) =>
      update((next) => {
        if (nextFrom) next.set(fromKey, nextFrom);
        else next.delete(fromKey);
        if (nextTo) next.set(toKey, nextTo);
        else next.delete(toKey);
      }, false),
    [update, fromKey, toKey],
  );

  const clearAll = useCallback(
    () =>
      update((next) => {
        next.delete(qKey);
        next.delete(fromKey);
        next.delete(toKey);
        facetDefs.forEach((def) => next.delete(facetKey(def.key)));
      }, false),
    [update, qKey, fromKey, toKey, facetDefs, facetKey],
  );

  const isFiltering =
    search.trim() !== "" ||
    from !== "" ||
    to !== "" ||
    facets.some((facet) => facet.selected.length > 0);

  return {
    config,
    total: items.length,
    filtered,
    search,
    from,
    to,
    facets,
    isFiltering,
    setSearch,
    toggleFacet,
    clearFacet,
    setRange,
    clearAll,
  };
}
