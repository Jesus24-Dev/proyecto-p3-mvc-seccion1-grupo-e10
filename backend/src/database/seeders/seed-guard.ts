export const SEED_SKIP_MESSAGE =
  "Base de datos ya sembrada; se omite el seed. Usa SEED_FORCE=1 para forzarlo.";

/** Decide si se debe sembrar: solo con la BD vacía o con SEED_FORCE=1. */
export function shouldSeed({
  existingUsers,
  force,
}: {
  existingUsers: number;
  force: boolean;
}): boolean {
  return force || existingUsers === 0;
}

export function isSeedForced(value: string | undefined): boolean {
  return value === "1" || value === "true";
}
