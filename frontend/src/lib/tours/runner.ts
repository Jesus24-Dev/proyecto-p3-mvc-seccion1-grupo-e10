import { driver, type Driver, type DriveStep } from "driver.js";
import "driver.js/dist/driver.css";
import "./tours.css";
import { getTour } from "./registry";
import { markOnboardingSeen, markTourDone } from "./storage";
import type { TourContext, TourDef, TourStep } from "./types";

export type TourEnv = {
  navigate: (to: string) => void;
  userId?: string;
};

type Run = {
  tour: TourDef;
  env: TourEnv;
  steps: TourStep[];
  els: Array<Element | undefined>;
  drv: Driver;
  ctx: TourContext;
  idx: number;
  locked: boolean;
  dead: boolean;
  observer: MutationObserver;
  timer: number;
};

let current: Run | null = null;
let keepAliveUntil = 0;

const FORM_DIALOGS = '[role="dialog"][data-tour$="-form"]';

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

function isVisible(el: Element | null): el is Element {
  return el !== null && el.getClientRects().length > 0;
}

function findVisible(selector: string): Element | null {
  return Array.from(document.querySelectorAll(selector)).find(isVisible) ?? null;
}

function dialogSelector(name: string) {
  return `[data-tour="${name}"][data-open]`;
}

/** Espera a que aparezca un elemento visible (observa el DOM y reintenta). */
function waitFor(selector: string, timeout = 2500): Promise<Element | null> {
  return new Promise((resolve) => {
    const first = findVisible(selector);
    if (first) {
      resolve(first);
      return;
    }
    let done = false;
    const finish = (el: Element | null) => {
      if (done) return;
      done = true;
      observer.disconnect();
      window.clearInterval(poll);
      window.clearTimeout(timer);
      resolve(el);
    };
    const check = () => {
      const el = findVisible(selector);
      if (el) finish(el);
    };
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    const poll = window.setInterval(check, 150);
    const timer = window.setTimeout(() => finish(null), timeout);
  });
}

/** Cierra los formularios que abrió el recorrido, descartando el borrador. */
async function closeTourDialogs() {
  const open = Array.from(document.querySelectorAll<HTMLElement>(FORM_DIALOGS)).filter(
    (el) => el.hasAttribute("data-open"),
  );
  if (open.length === 0) return;
  for (const dialog of open) {
    dialog.querySelector<HTMLElement>('[data-slot="dialog-close"]')?.click();
  }
  const start = Date.now();
  while (Date.now() - start < 1500) {
    if (!document.querySelector(`${FORM_DIALOGS}[data-open]`)) return;
    await sleep(60);
  }
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
}

/** Indica si el recorrido en curso debe sobrevivir al desmontaje del panel. */
export function isTourNavigating() {
  return current !== null && Date.now() < keepAliveUntil;
}

export function isTourRunning() {
  return current !== null;
}

export function stopTour() {
  if (current) finish(current, false);
}

function makeContext(env: TourEnv, vars: Record<string, string>): TourContext {
  return {
    vars,
    pathname: () => window.location.pathname,
    waitFor,
    navigate: async (path) => {
      const target = path.split("?")[0];
      if (window.location.pathname === target) return;
      keepAliveUntil = Date.now() + 4000;
      env.navigate(path);
      const start = Date.now();
      while (Date.now() - start < 5000) {
        if (window.location.pathname === target) break;
        await sleep(50);
      }
      keepAliveUntil = Date.now() + 1500;
    },
  };
}

type Prepared = { ok: false } | { ok: true; el?: Element };

async function prepare(run: Run, step: TourStep): Promise<Prepared> {
  if (!step.inDialog) {
    await closeTourDialogs();
  }
  if (run.dead) return { ok: false };
  if (step.route) {
    const to = typeof step.route === "function" ? await step.route(run.ctx) : step.route;
    if (to === null || run.dead) return { ok: false };
    await run.ctx.navigate(to);
  }
  if (step.inDialog) {
    const dialog = await waitFor(dialogSelector(step.inDialog), 1200);
    if (!dialog) return { ok: false };
  }
  if (!step.target) return { ok: true };
  const el = await waitFor(`[data-tour="${step.target}"]`, step.route ? 6000 : 1500);
  if (!el || run.dead) return { ok: false };
  if (step.inDialog || step.opens) {
    // Deja que termine la animación de apertura antes de medir el elemento.
    await sleep(280);
  }
  return { ok: true, el };
}

async function goTo(run: Run, from: number, dir: 1 | -1) {
  if (run.dead || run.locked || run.idx !== from) return;
  run.locked = true;
  try {
    let next = from + dir;
    while (next >= 0 && next < run.steps.length) {
      const result = await prepare(run, run.steps[next]);
      if (run.dead) return;
      if (result.ok) {
        run.idx = next;
        run.els[next] = result.el;
        if (run.drv.isActive()) {
          run.drv.moveTo(next);
        } else {
          run.drv.drive(next);
        }
        return;
      }
      next += dir;
    }
    if (dir > 0) {
      finish(run, true);
    }
  } finally {
    run.locked = false;
  }
}

async function onNext(run: Run) {
  if (run.dead || run.locked) return;
  const from = run.idx;
  const step = run.steps[from];
  if (from >= run.steps.length - 1) {
    finish(run, true);
    return;
  }
  if (step.opens && !document.querySelector(dialogSelector(step.opens))) {
    (run.els[from] as HTMLElement | undefined)?.click?.();
    await waitFor(dialogSelector(step.opens), 3000);
  }
  await goTo(run, from, 1);
}

function finish(run: Run, completed: boolean) {
  if (run.dead) return;
  run.dead = true;
  run.observer.disconnect();
  window.clearInterval(run.timer);
  if (current === run) current = null;
  if (completed && run.env.userId) {
    markTourDone(run.env.userId, run.tour.id);
  }
  try {
    run.drv.destroy();
  } catch {
    // El overlay ya no existe.
  }
  void closeTourDialogs().then(() => {
    const back = run.tour.returnTo;
    if (back && window.location.pathname !== back) {
      run.env.navigate(back);
    }
  });
}

function decoratePopover(run: Run, popover: HTMLElement, footerButtons: HTMLElement) {
  if (!popover.dataset.drlIsolated) {
    popover.dataset.drlIsolated = "1";
    // Los diálogos modales cierran al pulsar fuera; el popover del recorrido no debe cerrarlos.
    for (const type of ["pointerdown", "mousedown", "touchstart"]) {
      popover.addEventListener(type, (event) => event.stopPropagation());
    }
  }
  footerButtons.querySelector(".drl-tour-next")?.remove();
  const nextTour = run.tour.next ? getTour(run.tour.next) : undefined;
  if (nextTour && run.idx === run.steps.length - 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "drl-tour-next";
    button.textContent = `¿Seguimos con «${nextTour.title}»?`;
    button.addEventListener("click", () => {
      const env = run.env;
      finish(run, true);
      window.setTimeout(() => startTour(nextTour.id, env), 400);
    });
    popover.querySelector(".driver-popover-footer")?.after(button);
  }
}

/** Inicia un recorrido. Omite pasos cuyo elemento no existe para el rol o la pantalla. */
export function startTour(id: string, env: TourEnv) {
  const tour = getTour(id);
  if (!tour) return;
  stopTour();
  if (id === "welcome" && env.userId) {
    markOnboardingSeen(env.userId);
  }

  const steps = tour.steps.filter(
    (step) => !step.layout || !step.target || findVisible(`[data-tour="${step.target}"]`),
  );
  if (steps.length === 0) return;

  const vars: Record<string, string> = {};
  const els: Array<Element | undefined> = [];
  const ctx = makeContext(env, vars);

  const driveSteps: DriveStep[] = steps.map((step, k) => ({
    element: step.target ? () => els[k] as Element : undefined,
    popover: {
      title: step.title,
      description: step.description,
      side: step.side,
      align: step.align,
      nextBtnText: k === steps.length - 1 ? "Listo" : step.nextLabel,
      progressText: `${k + 1} de ${steps.length}`,
    },
  }));

  const run = {} as Run;
  const drv = driver({
    steps: driveSteps,
    popoverClass: "drl-tour",
    showProgress: true,
    nextBtnText: "Siguiente",
    prevBtnText: "Anterior",
    doneBtnText: "Listo",
    allowClose: true,
    stagePadding: 6,
    stageRadius: 10,
    overlayOpacity: 0.55,
    onNextClick: () => void onNext(run),
    onDoneClick: () => finish(run, true),
    onPrevClick: () => void goTo(run, run.idx, -1),
    onDestroyStarted: () => finish(run, false),
    onPopoverRender: (popover) => decoratePopover(run, popover.wrapper, popover.footerButtons),
  });

  const observer = new MutationObserver(() => {
    // El usuario abrió el formulario por su cuenta: seguimos.
    const step = run.steps[run.idx];
    if (step?.opens && document.querySelector(dialogSelector(step.opens))) {
      void goTo(run, run.idx, 1);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-open"] });

  // Si el usuario cierra el formulario en medio de sus pasos, termina el recorrido.
  const timer = window.setInterval(() => {
    if (run.locked || run.dead) return;
    const step = run.steps[run.idx];
    if (step?.inDialog && !document.querySelector(dialogSelector(step.inDialog))) {
      finish(run, false);
    }
  }, 400);

  Object.assign(run, {
    tour,
    env,
    steps,
    els,
    drv,
    ctx,
    idx: -1,
    locked: false,
    dead: false,
    observer,
    timer,
  } satisfies Run);
  current = run;
  void goTo(run, -1, 1);
}
