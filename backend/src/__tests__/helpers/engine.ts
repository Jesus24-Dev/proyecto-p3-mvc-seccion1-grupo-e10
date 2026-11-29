/**
 * Mock del motor de automatizaciones: conserva el módulo real, reemplaza los
 * `fire*` indicados y hace que safeFire devuelva la promesa tal cual (sin tragar errores).
 *
 *   vi.mock("../features/Automations/engine/index.js", async (orig) =>
 *     (await import("./helpers/engine")).engineMock(await orig<object>(), { fireOrderCompleted: mocks.fire }));
 */
export function engineMock(original: object, overrides: Record<string, unknown> = {}) {
  return { ...original, ...overrides, safeFire: (p: unknown) => p };
}
