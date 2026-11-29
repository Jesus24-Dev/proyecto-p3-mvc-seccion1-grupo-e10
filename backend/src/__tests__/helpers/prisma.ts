import { vi } from "vitest";

type Model = Record<string, unknown>;

/**
 * Fábrica del módulo `database/prisma`. Uso con vi.hoisted + vi.mock:
 *
 *   const mocks = vi.hoisted(() => ({ findUnique: vi.fn() }));
 *   vi.mock("../database/prisma", async () =>
 *     (await import("./helpers/prisma")).prismaModule({ orders: { findUnique: mocks.findUnique } }));
 */
export function prismaModule(models: Record<string, Model> = {}) {
  return { prisma: models };
}

/** Igual que prismaModule pero añade `$transaction` que ejecuta el callback con `tx`. */
export function prismaModuleWithTx(tx: object, models: Record<string, Model> = {}) {
  return {
    prisma: {
      ...models,
      $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
    },
  };
}

/** Módulo prisma donde cualquier modelo/método responde con findUnique/findFirst dados. */
export function prismaProxyModule(handlers: { findUnique: unknown; findFirst: unknown }) {
  return {
    prisma: new Proxy(
      {},
      {
        get: () =>
          new Proxy(
            {},
            {
              get: (_t, method) =>
                method === "findUnique" ? handlers.findUnique : handlers.findFirst,
            },
          ),
      },
    ),
  };
}

/** Atajo para crear un modelo con los métodos indicados como vi.fn(). */
export function modelMock<K extends string>(...methods: K[]) {
  return Object.fromEntries(methods.map((m) => [m, vi.fn()])) as Record<K, ReturnType<typeof vi.fn>>;
}
