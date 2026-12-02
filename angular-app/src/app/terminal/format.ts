// Helpers puros de formato para el HUD y los mensajes que arma la UI.

interface Unit {
  readonly limit: number;
  readonly suffix: string;
}

// De mayor a menor: se usa `UNITS[index - 1]` para promover cuando el
// redondeo a un decimal llega a 1000 (ej. 999.999 -> "1 M").
const UNITS: readonly Unit[] = [
  { limit: 1_000_000_000, suffix: 'B' },
  { limit: 1_000_000, suffix: 'M' },
  { limit: 1_000, suffix: 'k' }
];

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';

  const sign = value < 0 ? '-' : '';
  const absolute = Math.abs(value);

  for (let index = 0; index < UNITS.length; index++) {
    const unit = UNITS[index];
    if (absolute < unit.limit) continue;

    let scaled = roundToTenth(absolute / unit.limit);
    let suffix = unit.suffix;
    const higher = UNITS[index - 1];
    if (scaled >= 1000 && higher) {
      scaled = roundToTenth(absolute / higher.limit);
      suffix = higher.suffix;
    }
    return `${sign}${withDecimalComma(scaled)} ${suffix}`;
  }

  return `${sign}${Math.floor(absolute)}`;
}

/**
 * Multiplicadores de CPS: `formatNumber` redondea a entero por debajo de 1.000,
 * así que `×0,15` se vería como `×0`. Acá se conservan hasta dos decimales.
 */
export function formatMultiplier(value: number): string {
  if (!Number.isFinite(value)) return '1';

  const rounded = Math.round(value * 100) / 100;
  if (rounded >= 100) return formatNumber(rounded);

  const text = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return text.replace('.', ',');
}

function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

function withDecimalComma(value: number): string {
  return value.toFixed(1).replace(/\.0$/, '').replace('.', ',');
}

/**
 * CPS exacto para HUD/status: hasta 2 decimales con coma cuando no es entero,
 * sin abreviar ni mezclar floor con el multiplicador.
 */
export function formatEffective(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace('.', ',');
}
