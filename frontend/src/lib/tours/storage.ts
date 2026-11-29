const SEEN_PREFIX = "drl:onboarding:v1:";
const DONE_PREFIX = "drl:tours:v1:";
export const TOURS_EVENT = "drl:tours-changed";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Sin almacenamiento: el recorrido simplemente puede repetirse.
  }
}

export function onboardingKey(userId: string) {
  return `${SEEN_PREFIX}${userId}`;
}

export function hasSeenOnboarding(userId: string) {
  return read(onboardingKey(userId)) === "1";
}

export function markOnboardingSeen(userId: string) {
  write(onboardingKey(userId), "1");
}

/** JSON crudo de los recorridos completados (estable para useSyncExternalStore). */
export function readDoneRaw(userId: string | undefined): string {
  return userId ? (read(`${DONE_PREFIX}${userId}`) ?? "") : "";
}

export function parseDone(raw: string): Record<string, boolean> {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    return value && typeof value === "object"
      ? (value as Record<string, boolean>)
      : {};
  } catch {
    return {};
  }
}

export function markTourDone(userId: string, tourId: string) {
  const done = parseDone(readDoneRaw(userId));
  done[tourId] = true;
  write(`${DONE_PREFIX}${userId}`, JSON.stringify(done));
  window.dispatchEvent(new Event(TOURS_EVENT));
}

export function subscribeTours(callback: () => void) {
  window.addEventListener(TOURS_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(TOURS_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
