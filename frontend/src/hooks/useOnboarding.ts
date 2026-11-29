import { useCallback, useEffect } from "react";
import {
  hasSeenOnboarding,
  startOnboarding,
  stopOnboarding,
} from "@/lib/onboarding";

/**
 * Recorrido guiado del panel. Se inicia solo en la primera visita de cada
 * usuario (por navegador) y se puede repetir con `start`.
 */
export function useOnboarding(userId: string | undefined) {
  useEffect(() => {
    if (!userId || hasSeenOnboarding(userId)) {
      return;
    }
    // Espera a que el layout (y sus elementos) estén montados y pintados.
    const timer = window.setTimeout(() => {
      requestAnimationFrame(() => startOnboarding(userId));
    }, 900);
    return () => {
      window.clearTimeout(timer);
    };
  }, [userId]);

  useEffect(() => stopOnboarding, []);

  return useCallback(() => startOnboarding(userId), [userId]);
}
