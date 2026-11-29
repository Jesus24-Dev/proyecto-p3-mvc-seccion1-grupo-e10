import { useCallback, useEffect, useRef, useState } from "react";

export type AutosaveStatus = "clean" | "dirty" | "saving" | "error";

type UseAutosaveOptions = {
  /** Firma serializada del estado editable; cambia con cada edición. */
  sig: string;
  /** Falso mientras se carga: la firma aún no es la base guardada. */
  ready: boolean;
  /** Pausa el autoguardado (p. ej. mientras se arrastra un nodo). */
  paused: boolean;
  /** Falso si el flujo no puede guardarse solo (nuevo o inválido). */
  canAutosave: boolean;
  /** Persiste el estado actual; devuelve un mensaje de error o null. */
  save: () => Promise<string | null>;
  delay?: number;
};

/**
 * Autoguardado con debounce. Serializa los guardados (uno en vuelo y, si hubo
 * ediciones mientras tanto, otro después con lo más reciente) y nunca marca
 * como guardado algo más nuevo que lo que realmente se envió.
 */
export function useAutosave({
  sig,
  ready,
  paused,
  canAutosave,
  save,
  delay = 1500,
}: UseAutosaveOptions) {
  const [savedSig, setSavedSig] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failedSig, setFailedSig] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  const latest = useRef({ sig, save, canAutosave, savedSig });
  const inFlight = useRef(false);
  const mounted = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Base: la primera firma estable tras cargar cuenta como "guardada".
  if (!ready && savedSig !== null) {
    setSavedSig(null);
    setFailedSig(null);
  } else if (ready && savedSig === null) {
    setSavedSig(sig);
  }

  useEffect(() => {
    latest.current = { sig, save, canAutosave, savedSig };
  });

  const run = useCallback(async (force: boolean): Promise<string | null> => {
    if (inFlight.current) {
      return null;
    }
    const { sig: sigAtStart, save: saveFn } = latest.current;
    if (!force && sigAtStart === latest.current.savedSig) {
      return null;
    }
    inFlight.current = true;
    setSaving(true);
    let error: string | null;
    try {
      error = await saveFn();
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "Error al guardar";
    }
    inFlight.current = false;
    if (!mounted.current) {
      return error;
    }
    setSaving(false);
    if (error) {
      setFailedSig(sigAtStart);
    } else {
      // Se marca como guardado lo enviado, no lo que haya ahora en pantalla.
      latest.current.savedSig = sigAtStart;
      setSavedSig(sigAtStart);
      setFailedSig(null);
      setSavedAt(new Date());
    }
    return error;
  }, []);

  const dirty = ready && savedSig !== null && sig !== savedSig;
  const failed = failedSig !== null && failedSig === sig;

  useEffect(() => {
    // Un solo guardado en vuelo; al terminar, este efecto reprograma el
    // siguiente con lo más reciente.
    if (!dirty || paused || !canAutosave || failed || saving) {
      return;
    }
    timer.current = setTimeout(() => void run(false), delay);
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };
  }, [dirty, paused, canAutosave, failed, saving, sig, savedSig, delay, run]);

  // Al desmontar (navegación): guarda lo pendiente, en la medida de lo posible.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const {
        sig: current,
        save: saveFn,
        canAutosave: ok,
        savedSig: base,
      } = latest.current;
      if (
        ok &&
        base !== null &&
        current !== base &&
        !inFlight.current
      ) {
        void saveFn();
      }
    };
  }, []);

  const unsaved = dirty || saving;
  useEffect(() => {
    if (!unsaved) {
      return;
    }
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [unsaved]);

  /** Guarda ahora (botón "Guardar" o "Reintentar"). */
  const saveNow = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    return run(true);
  }, [run]);

  /** Marca la firma actual como guardada (tras crear el flujo). */
  const status: AutosaveStatus = saving
    ? "saving"
    : failed
      ? "error"
      : dirty
        ? "dirty"
        : "clean";

  return { status, savedAt, saveNow };
}
