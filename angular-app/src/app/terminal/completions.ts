// Candidatos de autocompletado y sugerencias contextuales de la terminal,
// derivados del índice de `commands.ts` y del contenido ya exportado.
import {
  DUNGEON_ALIASES,
  UPGRADE_ALIASES,
  findDungeonKey,
  getDungeonByKey,
  normalizeText,
  type Upgrade
} from '../game-engine/content';
import { COMMAND_ALIASES, COMMAND_NAMES, HELP_COMMAND_NAMES } from '../game-engine/commands';
import {
  getUpgradeCost,
  isDungeonUnlocked,
  type GameState
} from '../game-engine/game-engine';

export const COMMANDS_COMPLETIONS: readonly string[] = COMMAND_NAMES;

const LIST_TARGETS: readonly string[] = ['achievements', 'logros', 'mejoras', 'upgrades'];
const MAX_SUGGESTIONS = 5;

// Estructural a propósito: acepta `GameState` sin depender de su forma completa.
export interface CompletionState {
  readonly upgrades: Readonly<Record<string, unknown>>;
}

export interface Suggestion {
  readonly value: string;
  readonly label: string;
  readonly description: string;
}

/**
 * Devuelve las entradas completas que reemplazan a `currentInput`.
 * Sin candidatos devuelve un array vacío (la terminal no cambia nada).
 */
export function complete(currentInput: string, state: CompletionState): string[] {
  const input = currentInput.replace(/^\s+/, '');
  const firstToken = /\S+/.exec(input);
  if (!firstToken) return sortCandidates(COMMANDS_COMPLETIONS);

  const token = firstToken[0].toLowerCase();
  const rest = input.slice(firstToken[0].length);

  if (!rest.trim()) {
    const matches = sortCandidates(COMMANDS_COMPLETIONS.filter(command => command.startsWith(token)));
    if (matches.length === 1 && matches[0] === token) return argumentCompletions(token, '', state);
    return matches;
  }

  return argumentCompletions(token, rest.trimStart().toLowerCase(), state);
}

/**
 * Sugerencias acotadas para mostrar bajo el prompt. Reutiliza `complete()` y
 * solo filtra por disponibilidad según el estado; no crea un catálogo nuevo.
 */
export function suggestCommands(
  currentInput: string,
  state: GameState,
  limit = MAX_SUGGESTIONS
): Suggestion[] {
  const trimmed = currentInput.replace(/^\s+/, '');
  if (!trimmed.trim()) return [];

  const candidates = complete(currentInput, state);

  // Al escribir el primer token, `complete()` salta a los argumentos si el
  // comando ya coincide exacto. La sugerencia del comando también sirve.
  if (/^\S+$/.test(trimmed)) {
    const token = trimmed.toLowerCase();
    for (const command of COMMANDS_COMPLETIONS.filter(item => item.startsWith(token))) {
      if (!candidates.includes(command)) candidates.push(command);
    }
  }

  const seen = new Set<string>();
  return candidates
    .filter(value => {
      const key = value.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((left, right) => left.localeCompare(right, 'es'))
    .filter(value => isAvailable(value, state))
    .slice(0, Math.max(0, limit))
    .map(value => ({ value, label: value, description: describe(value, state) }));
}

function argumentCompletions(
  command: string,
  prefix: string,
  state: CompletionState
): string[] {
  return sortCandidates(
    argumentPool(command, state)
      .filter(argument => argument.toLowerCase().startsWith(prefix))
      .map(argument => `${command} ${argument}`)
  );
}

function argumentPool(command: string, state: CompletionState): string[] {
  switch (command) {
    case 'explore':
    case 'explorar':
    case 'entrar':
      return Object.keys(DUNGEON_ALIASES);
    case 'buy':
    case 'comprar':
    case 'compra':
      return [...new Set([...Object.keys(UPGRADE_ALIASES), ...Object.keys(state.upgrades)])];
    case 'list':
    case 'lista':
    case 'listar':
      return [...LIST_TARGETS];
    case 'help':
    case 'ayuda':
    case 'comandos':
      return [...HELP_COMMAND_NAMES];
    default:
      return [];
  }
}

function sortCandidates(candidates: readonly string[]): string[] {
  return [...candidates].sort((left, right) => left.localeCompare(right, 'es'));
}

function isAvailable(value: string, state: GameState): boolean {
  const [head, ...rest] = value.split(/\s+/);
  const canonical = resolveCanonical(head);
  const target = rest.join(' ');

  switch (canonical) {
    case 'jueves':
    case 'blessing':
    case 'emergency':
      return state.thursdayModeUnlocked;
    case 'rogue':
    case 'risk':
    case 'safe':
    case 'endrun':
      return state.postGameCompleted || state.roguelikeModeActive;
    case 'credits':
      return state.postGameCompleted;
    case 'exit':
    case 'map':
    case 'go':
    case 'fight':
      return state.inDungeon;
    case 'explore': {
      if (!target) return true;
      const key = findDungeonKey(target);
      return key ? isDungeonUnlocked(state, key) : true;
    }
    default:
      return true;
  }
}

function resolveCanonical(command: string): string {
  if (command === 'list' || command === 'lista' || command === 'listar') return 'list';
  if (command === 'mejoras' || command === 'logros') return 'list';
  return COMMAND_ALIASES[command] ?? command;
}

function describe(value: string, state: GameState): string {
  const [head, ...rest] = value.split(/\s+/);
  const canonical = resolveCanonical(head);
  const target = rest.join(' ');

  if (canonical === 'explore' && target) {
    const key = findDungeonKey(target);
    const dungeon = key ? getDungeonByKey(key) : undefined;
    if (dungeon) return `Mazmorra: ${dungeon.displayName}.`;
  }

  if (canonical === 'buy' && target) {
    const upgrade = findUpgrade(target, state);
    if (upgrade) {
      const cost = Math.round(getUpgradeCost(upgrade));
      return `${upgrade.name} · ${cost} café.`;
    }
  }

  if (canonical === 'help' && target) return `Ayuda de "${target}".`;

  if (canonical === 'list') {
    if (target === 'achievements' || target === 'logros') return 'Listá los logros.';
    if (target === 'upgrades' || target === 'mejoras') return 'Listá las mejoras y sus costos.';
  }

  return COMMAND_DESCRIPTIONS[canonical] ?? 'Comando disponible.';
}

function findUpgrade(target: string, state: GameState): Upgrade | undefined {
  const normalized = normalizeText(target);
  const key = Object.entries(UPGRADE_ALIASES)
    .find(([alias]) => normalizeText(alias) === normalized)?.[1]
    ?? (state.upgrades[normalized] ? normalized : undefined);
  return key ? state.upgrades[key] : undefined;
}

const COMMAND_DESCRIPTIONS: Readonly<Record<string, string>> = {
  help: 'Mostrá la ayuda general o de un comando.',
  status: 'Mirá café, CPS, vida y acto.',
  buy: 'Comprá una mejora.',
  list: 'Listá mejoras o logros.',
  boss: 'Consultá el jefe activo o pendiente.',
  save: 'Guardá la partida en el navegador.',
  load: 'Cargá la última partida guardada.',
  reset: 'Reiniciá la partida desde cero.',
  story: 'Leé los diálogos desbloqueados.',
  explore: 'Entrá a una mazmorra.',
  go: 'Movete por la mazmorra.',
  exit: 'Salí de la mazmorra.',
  map: 'Dibujá el mapa de la mazmorra.',
  dungeons: 'Listá las mazmorras.',
  mail: 'Mandá un correo por café.',
  work: 'Ganá café a mano.',
  donate: 'Doná café por un bonus de CPS.',
  fight: 'Atacá al enemigo o jefe activo.',
  jueves: 'Activá o consultá el Feliz Jueves.',
  blessing: 'Gastá FO por el doble de CPS.',
  emergency: 'Gastá FO por café inmediato.',
  rogue: 'Iniciá una partida roguelike.',
  risk: 'Arriesgá reserva en el evento actual.',
  safe: 'Cubrite gastando reserva.',
  endrun: 'Retirate sin recompensa.',
  fixnan: 'Repará valores inválidos.',
  credits: 'Mirá los créditos.',
  clear: 'Limpiá el scrollback.',
  history: 'Mirá los comandos usados.'
};
