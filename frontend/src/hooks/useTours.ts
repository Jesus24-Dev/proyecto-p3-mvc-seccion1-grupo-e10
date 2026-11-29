import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { isTourNavigating, startTour, stopTour } from "@/lib/tours/runner";
import { WELCOME_TOUR_ID } from "@/lib/tours/registry";
import {
  hasSeenOnboarding,
  parseDone,
  readDoneRaw,
  subscribeTours,
} from "@/lib/tours/storage";

/**
 * Recorridos guiados del panel. La bienvenida se inicia sola en la primera
 * visita de cada usuario (por navegador); el resto se inicia desde el
 * Centro de ayuda con `start`.
 */
export function useTours(userId: string | undefined) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!userId || hasSeenOnboarding(userId)) {
      return;
    }
    // Espera a que el layout (y sus elementos) estén montados y pintados.
    const timer = window.setTimeout(() => {
      requestAnimationFrame(() =>
        startTour(WELCOME_TOUR_ID, { navigate, userId }),
      );
    }, 900);
    return () => {
      window.clearTimeout(timer);
    };
    // Solo al montar para cada usuario: `navigate` cambia con la ruta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // El panel se desmonta al pasar al editor de automatizaciones: el recorrido sigue.
  useEffect(
    () => () => {
      if (!isTourNavigating()) stopTour();
    },
    [],
  );

  const doneRaw = useSyncExternalStore(
    subscribeTours,
    () => readDoneRaw(userId),
    () => "",
  );
  const done = useMemo(() => parseDone(doneRaw), [doneRaw]);

  const start = useCallback(
    (id: string) => startTour(id, { navigate, userId }),
    [navigate, userId],
  );

  return { start, done };
}
