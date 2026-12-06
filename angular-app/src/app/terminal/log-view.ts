// O20: el scrollback sigue siendo texto plano (<pre>) para conservar el formato
// de terminal, pero las salidas largas (panel del Jueves, créditos, ayuda)
// reciben semántica: encabezados y listas reales donde corresponden.
import { LineSeverity, classifyLine } from './line-format';

export interface LogBlock {
  readonly kind: 'heading' | 'list' | 'line';
  readonly severity: LineSeverity;
  readonly text?: string;
  readonly level?: number;
  readonly items?: readonly string[];
}

const HEADING_PATTERNS: readonly RegExp[] = [
  /^=+\s.*\s=+$/, // === COMANDOS ===, === GUION DESBLOQUEADO ===
  /^⏰ FELIZ JUEVES\b/,
  /^🍹 BUEN FINDE ACTIVO\b/,
  /^🏆 ¡FELIZ JUEVES COMPLETADO!?/,
  /^🏆 ANCLETO'S COFFEE WORLD$/,
  /^🎮 PARTIDA ROGUELIKE\b/
];

// Ítems de ayuda (`1. …`), listas de historia (`1. [Acto…`) y eventos (`• …`).
const LIST_ITEM_PATTERN = /^\s*(?:\d+[.)]\s+|•\s+|[-*]\s+)/;

export function isHeadingLine(text: string): boolean {
  const trimmed = text.trim();
  return HEADING_PATTERNS.some(pattern => pattern.test(trimmed));
}

export function isListItemLine(text: string): boolean {
  return LIST_ITEM_PATTERN.test(text);
}

export function buildLogBlocks(lines: readonly string[]): LogBlock[] {
  const blocks: LogBlock[] = [];
  let list: { severity: LineSeverity; items: string[] } | null = null;

  const flushList = (): void => {
    if (!list) return;
    blocks.push({ kind: 'list', severity: list.severity, items: list.items });
    list = null;
  };

  for (const text of lines) {
    const severity = classifyLine(text);
    if (isListItemLine(text)) {
      if (list && list.severity === severity) {
        list.items.push(text);
      } else {
        flushList();
        list = { severity, items: [text] };
      }
      continue;
    }
    flushList();
    if (isHeadingLine(text)) {
      blocks.push({ kind: 'heading', severity, text, level: 3 });
    } else {
      blocks.push({ kind: 'line', severity, text });
    }
  }
  flushList();
  return blocks;
}
