// Clasificación pura de líneas del log para colorearlas por severidad.

export type LineSeverity = 'input' | 'error' | 'success' | 'warning' | 'info';

// `⚠` sin selector de variación: cubre `⚠` y `⚠️`.
const WARNING_MARKERS: readonly string[] = ['⚠'];
const ERROR_MARKERS: readonly string[] = [
  '❌',
  '🧱',
  '❓',
  'No conozco',
  'No hay',
  'No te alcanza',
  'No existe',
  'Necesitás',
  'Esperá',
  'se abre en el acto'
];
// `bloqueado` pero no `desbloqueado` (que es un logro).
const BLOCKED_PATTERN = /(?<!\w)bloquead[oa]/;
const SUCCESS_MARKERS: readonly string[] = [
  '✅',
  '🏆',
  '🎉',
  'Compraste',
  'Ganaste',
  'derrotaste',
  '¡LOGRO'
];

export function classifyLine(text: string): LineSeverity {
  const line = text.trim();
  if (!line) return 'info';
  if (line.startsWith('>')) return 'input';

  const lower = line.toLowerCase();
  if (matches(lower, WARNING_MARKERS)) return 'warning';
  if (matches(lower, ERROR_MARKERS) || BLOCKED_PATTERN.test(lower)) return 'error';
  if (matches(lower, SUCCESS_MARKERS)) return 'success';
  return 'info';
}

function matches(line: string, markers: readonly string[]): boolean {
  return markers.some(marker => line.includes(marker.toLowerCase()));
}
