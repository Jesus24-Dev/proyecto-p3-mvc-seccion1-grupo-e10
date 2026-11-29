export type TestScope = { all: boolean; ids: string[] };

export const ALL_SCOPE: TestScope = { all: true, ids: [] };

/**
 * Reemplaza resolveAgencyScope/resolveWriteScope y conserva el resto del módulo.
 * Uso (vi.mock se eleva, por eso el import es dinámico dentro de la fábrica):
 *
 *   vi.mock("../features/Auth/agencyScope.js", async (orig) =>
 *     (await import("./helpers/scope")).agencyScopeMock(await orig<object>(), () => mocks.scope));
 *
 * Sin segundo argumento el alcance es siempre "todas las agencias".
 */
export function agencyScopeMock(
  original: object,
  getScope: () => TestScope = () => ALL_SCOPE,
) {
  return {
    ...original,
    resolveWriteScope: async () => getScope(),
    resolveAgencyScope: async () => getScope(),
  };
}
