// Todos los montos se guardan en USD. La tasa Bs/USD (system_config.bs_rate)
// son bolívares por 1 USD; 0 o inválida = sin configurar (no se muestra Bs).

const usdFormatter = new Intl.NumberFormat("es-VE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "USD 120,00". */
export function formatUsd(usd: number): string {
  return `USD ${usdFormatter.format(usd)}`;
}

/** USD → Bs, o null si no hay tasa configurada. */
export function toBs(usd: number, bsRate: number): number | null {
  return Number.isFinite(bsRate) && bsRate > 0 ? usd * bsRate : null;
}

/** "Bs 132.000,00", o "" si no hay tasa. */
export function formatBs(usd: number, bsRate: number): string {
  const bs = toBs(usd, bsRate);
  return bs === null ? "" : `Bs ${usdFormatter.format(bs)}`;
}

/** "USD 120,00 · Bs 132.000,00" (solo USD si no hay tasa). */
export function formatUsdWithBs(usd: number, bsRate: number): string {
  const base = `USD ${usdFormatter.format(usd)}`;
  const bs = formatBs(usd, bsRate);
  return bs ? `${base} · ${bs}` : base;
}
