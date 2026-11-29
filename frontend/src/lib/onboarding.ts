import { driver, type DriveStep } from "driver.js";
import "driver.js/dist/driver.css";
import "./onboarding.css";

const STORAGE_PREFIX = "drl:onboarding:v1:";

/** Pasos del recorrido. Cada `tour` apunta a un atributo data-tour del layout. */
const STEPS: Array<{ tour?: string; title: string; description: string }> = [
  {
    title: "Bienvenido a Dr Logistics",
    description:
      "Te mostramos en un minuto dónde está todo lo que necesitas para operar tus envíos.",
  },
  {
    tour: "sidebar",
    title: "Menú de navegación",
    description:
      "Desde aquí llegas a cada sección del panel. Está agrupado por operación, CRM y análisis.",
  },
  {
    tour: "nav-orders",
    title: "Envíos y paquetes",
    description:
      "Registra envíos, revisa el estado de cada paquete y sigue su recorrido hasta la entrega.",
  },
  {
    tour: "nav-pipeline",
    title: "Pipeline",
    description:
      "Mueve los envíos entre etapas con un arrastre y detecta de un vistazo cuáles se atrasan.",
  },
  {
    tour: "nav-contacts",
    title: "Contactos",
    description:
      "Tus clientes y destinatarios en un solo lugar, con su historial de envíos.",
  },
  {
    tour: "nav-automations",
    title: "Automatizaciones",
    description:
      "Envía avisos y haz seguimiento automático cuando un paquete cambia de estado.",
  },
  {
    tour: "agency-switcher",
    title: "Agencia activa",
    description:
      "Cambia de agencia para ver solo sus datos, o elige todas para ver la red completa.",
  },
  {
    tour: "notifications",
    title: "Notificaciones",
    description: "Aquí aparecen las alertas importantes de tu operación.",
  },
  {
    tour: "theme-toggle",
    title: "Modo claro u oscuro",
    description: "Elige la apariencia que sea más cómoda para tus ojos.",
  },
  {
    tour: "profile-menu",
    title: "Tu cuenta",
    description: "Revisa tus ajustes o cierra sesión desde este menú.",
  },
  {
    tour: "tour-button",
    title: "¿Quieres verlo otra vez?",
    description: "Puedes repetir este recorrido aquí cuando quieras.",
  },
];

function isVisible(el: Element | null): el is Element {
  return el !== null && el.getClientRects().length > 0;
}

function readFlag(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(key: string) {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Sin almacenamiento: el recorrido simplemente puede repetirse.
  }
}

export function onboardingKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

export function hasSeenOnboarding(userId: string) {
  return readFlag(onboardingKey(userId));
}

export function markOnboardingSeen(userId: string) {
  writeFlag(onboardingKey(userId));
}

type Tour = ReturnType<typeof driver>;
let active: Tour | null = null;

export function stopOnboarding() {
  active?.destroy();
  active = null;
}

/** Inicia el recorrido omitiendo los pasos cuyo elemento no existe o no se ve. */
export function startOnboarding(userId?: string) {
  stopOnboarding();
  if (userId) {
    markOnboardingSeen(userId);
  }

  const steps: DriveStep[] = [];
  for (const step of STEPS) {
    const popover = { title: step.title, description: step.description };
    if (!step.tour) {
      steps.push({ popover });
      continue;
    }
    const selector = `[data-tour="${step.tour}"]`;
    const el = Array.from(document.querySelectorAll(selector)).find(isVisible);
    if (el) {
      steps.push({ element: el, popover });
    }
  }
  if (steps.length === 0) {
    return;
  }

  active = driver({
    steps,
    popoverClass: "drl-tour",
    showProgress: true,
    progressText: "{{current}} de {{total}}",
    nextBtnText: "Siguiente",
    prevBtnText: "Anterior",
    doneBtnText: "Listo",
    allowClose: true,
    stagePadding: 6,
    stageRadius: 10,
    overlayOpacity: 0.55,
    onDestroyed: () => {
      active = null;
    },
  });
  active.drive();
}
