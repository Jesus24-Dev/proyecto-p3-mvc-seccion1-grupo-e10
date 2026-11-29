import { useCallback, useEffect, useRef, useState } from "react";
import { ApiRequestError } from "../api";
import { useAuth } from "../context/AuthContext";
import { useActiveAgency } from "../context/AgencyContext";

const NOT_LOADED = Symbol("not-loaded");

/**
 * Carga los datos de una página y centraliza el manejo de errores:
 * un 401/403 cierra la sesión; el resto se expone como mensaje.
 */
export function usePageData<T>(loader: () => Promise<T>) {
  const { expireSession } = useAuth();
  // La subcuenta activa viaja como cabecera en cada petición; al cambiarla hay
  // que recargar para reflejar el nuevo alcance (vista agregada ↔ subcuenta).
  const { activeAgencyId } = useActiveAgency();
  const [data, setData] = useState<T | null>(null);
  const [isReloading, setIsReloading] = useState(false);
  // Clave de la última carga terminada; mientras no coincida con la subcuenta
  // activa, la página se considera cargando (sin setState síncrono en efectos).
  const [loadedKey, setLoadedKey] = useState<string | null | typeof NOT_LOADED>(
    NOT_LOADED,
  );
  const [error, setError] = useState<string | null>(null);
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });

  const load = useCallback(async () => {
    try {
      const result = await loaderRef.current();
      setData(result);
      setError(null);
    } catch (caughtError) {
      if (
        caughtError instanceof ApiRequestError &&
        (caughtError.statusCode === 401 || caughtError.statusCode === 403)
      ) {
        expireSession(caughtError.message);
        return;
      }

      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "No se pudieron cargar los datos.",
      );
    }
  }, [expireSession]);

  const reload = useCallback(async () => {
    setIsReloading(true);
    setError(null);
    await load();
    setIsReloading(false);
  }, [load]);

  useEffect(() => {
    let isCancelled = false;
    // Recarga también cuando cambia la subcuenta activa.
    void load().finally(() => {
      if (!isCancelled) {
        setLoadedKey(activeAgencyId);
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [load, activeAgencyId]);

  const isLoading = isReloading || loadedKey !== activeAgencyId;

  return { data, isLoading, error, reload };
}

/**
 * Ejecuta una mutación (crear/editar/eliminar) con el mismo tratamiento
 * de sesión expirada; devuelve el mensaje de error para mostrarlo en línea.
 */
export function useMutationHandler() {
  const { expireSession } = useAuth();

  return useCallback(
    async (mutate: () => Promise<void>): Promise<string | null> => {
      try {
        await mutate();
        return null;
      } catch (caughtError) {
        if (
          caughtError instanceof ApiRequestError &&
          (caughtError.statusCode === 401 || caughtError.statusCode === 403)
        ) {
          expireSession(caughtError.message);
          return null;
        }

        return caughtError instanceof Error
          ? caughtError.message
          : "La operación no se pudo completar.";
      }
    },
    [expireSession],
  );
}
