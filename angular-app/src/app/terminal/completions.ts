// Candidatos de autocompletado y sugerencias contextuales de la terminal,
// derivados del índice de `commands.ts` y del contenido ya exportado.
import {
  DUNGEON_ALIASES,
  UPGRADE_ALIASES,
  getDungeonAlias,
  getDungeonByKey,
  normalizeText
} from '../game-engine/content';
import { COMMAND_ALIASES, COMMAND_NAMES, HELP_COMMAND_NAMES } from '../game-engine/commands';
import {
  getCurrentAct,
  getUpgradeCost,
  type GameState
} from '../game-engine/game-engine';

export const COMMANDS_COMPLETIONS: readonly string[] = COMMAND_NAMES;

const LIST_TARGETS: readonly string[] = ['achievements', 'logros', 'mejoras', 'upgrades'];
export const MAX_SUGGESTIONS = 6;

// Estructural a propósito: acepta `GameState` sin depender de su forma completa.
export interface CompletionState {
  readonly upgrades: Readonly<Record<string, unknown>>;
}

export interface Suggestion {
  readonly value: string;
  readonly label: string;
  readonly description: string;
}

export interface SuggestionResult {
  readonly items: readonly Suggestion[];
  readonly remaining: number;
}

interface CommandEntry {
  readonly canonical: string;
  readonly visible: string;
  readonly description: string;
  readonly available: (state: GameState) => boolean;
}

const ALWAYS = (): boolean => true;
const IN_DUNGEON = (state: GameState): boolean => state.inDungeon;

const COMMAND_ENTRIES: readonly CommandEntry[] = [
  { canonical: 'work', visible: 'trabajar', description: 'Ganá café a mano (cada 5 s).', available: ALWAYS },
  { canonical: 'buy', visible: 'comprar', description: 'Comprá una mejora.', available: ALWAYS },
  { canonical: 'list', visible: 'lista', description: 'Mirá mejoras o logros.', available: ALWAYS },
  { canonical: 'status', visible: 'estado', description: 'Mirá café, total, CPS, vida y acto.', available: ALWAYS },
  { canonical: 'dungeons', visible: 'mazmorras', description: 'Mirá las mazmorras y su estado.', available: ALWAYS },
  { canonical: 'explore', visible: 'explorar', description: 'Entrá a una mazmorra.', available: ALWAYS },
  { canonical: 'map', visible: 'mapa', description: 'Mirá el mapa de la mazmorra.', available: IN_DUNGEON },
  { canonical: 'go', visible: 'ir', description: 'Movete por la mazmorra.', available: IN_DUNGEON },
  { canonical: 'fight', visible: 'pelear', description: 'Atacá al enemigo que tenés al lado.', available: IN_DUNGEON },
  { canonical: 'exit', visible: 'salir', description: 'Salí de la mazmorra.', available: IN_DUNGEON },
  { canonical: 'boss', visible: 'jefe', description: 'Mirá el jefe actual o el próximo.', available: ALWAYS },
  { canonical: 'mail', visible: 'correo', description: 'Mandá un correo por café (cada 2 min).', available: ALWAYS },
  { canonical: 'donate', visible: 'donar', description: 'Doná 100 café por +25% de CPS durante 90 s.', available: ALWAYS },
  { canonical: 'save', visible: 'guardar', description: 'Guardá ahora.', available: ALWAYS },
  { canonical: 'load', visible: 'cargar', description: 'Recargá el último guardado.', available: ALWAYS },
  { canonical: 'story', visible: 'historia', description: 'Releé los diálogos desbloqueados.', available: ALWAYS },
  { canonical: 'history', visible: 'historial', description: 'Mirá los comandos que usaste.', available: ALWAYS },
  { canonical: 'clear', visible: 'limpiar', description: 'Limpiá la pantalla.', available: ALWAYS },
  { canonical: 'help', visible: 'ayuda', description: 'Mirá todos los comandos.', available: ALWAYS },
  { canonical: 'fixnan', visible: 'reparar', description: 'Normalizá valores inválidos.', available: ALWAYS },
  { canonical: 'reset', visible: 'reiniciar', description: 'Borrá la partida y empezar de cero.', available: ALWAYS },
  { canonical: 'jueves', visible: 'jueves', description: 'Mirá el Feliz Jueves.', available: thursdayAvailable },
  { canonical: 'blessing', visible: 'bendicion', description: 'Gastá Favor de Oficina en ×2 CPS.', available: thursdayAvailable },
  { canonical: 'emergency', visible: 'emergencia', description: 'Gastá Favor de Oficina en café.', available: thursdayAvailable },
  { canonical: 'rogue', visible: 'roguelike', description: 'Jugá 5 eventos con riesgo.', available: roguelikeAvailable },
  { canonical: 'risk', visible: 'arriesgar', description: 'Arriesgá en el evento actual.', available: roguelikeAvailable },
  { canonical: 'safe', visible: 'cubrir', description: 'Cubrite en el evento actual.', available: roguelikeAvailable },
  { canonical: 'endrun', visible: 'retirarse', description: 'Abandoná la partida.', available: roguelikeAvailable },
  { canonical: 'credits', visible: 'creditos', description: 'Mirá los créditos (al terminar la historia).', available: creditsAvailable }
];

const ENTRY_BY_CANONICAL = new Map(COMMAND_ENTRIES.map(entry => [entry.canonical, entry]));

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
 * Sugerencias acotadas para mostrar bajo el prompt. Reutiliza el catálogo
 * visible del copy deck y el estado para filtrar lo que todavía no existe.
 */
export function suggestCommands(
  currentInput: string,
  state: GameState,
  limit = MAX_SUGGESTIONS
): Suggestion[] {
  return [...suggestCommandsWithOverflow(currentInput, state, limit).items];
}

export function suggestCommandsWithOverflow(
  currentInput: string,
  state: GameState,
  limit = MAX_SUGGESTIONS
): SuggestionResult {
  const all = collectSuggestions(currentInput, state);
  const items = all.slice(0, Math.max(0, limit));
  return { items, remaining: all.length - items.length };
}

function collectSuggestions(currentInput: string, state: GameState): Suggestion[] {
  const trimmed = currentInput.replace(/^\s+/, '');
  if (!trimmed.trim()) return [];

  const firstToken = /\S+/.exec(trimmed);
  if (!firstToken) return [];

  const token = firstToken[0].toLowerCase();
  const rest = trimmed.slice(firstToken[0].length);

  if (rest.length === 0) return commandSuggestions(token, state);

  const canonical = resolveCanonical(token);
  return argumentSuggestions(canonical, normalizeText(rest.trim()), state);
}

function commandSuggestions(token: string, state: GameState): Suggestion[] {
  const canonicals = new Set<string>();
  for (const name of COMMANDS_COMPLETIONS) {
    if (!name.startsWith(token)) continue;
    const canonical = resolveCanonical(name);
    if (ENTRY_BY_CANONICAL.has(canonical)) canonicals.add(canonical);
  }

  return [...canonicals]
    .map(canonical => ENTRY_BY_CANONICAL.get(canonical))
    .filter((entry): entry is CommandEntry => Boolean(entry))
    .filter(entry => entry.available(state))
    .sort((left, right) => left.visible.localeCompare(right.visible, 'es'))
    .map(toSuggestion);
}

function argumentSuggestions(command: string, prefix: string, state: GameState): Suggestion[] {
  switch (command) {
    case 'buy':
      return upgradeSuggestions(prefix, state);
    case 'explore':
      return dungeonSuggestions(prefix, state);
    case 'help':
      return helpSuggestions(prefix, state);
    case 'list':
      return listSuggestions(prefix);
    case 'go':
      return state.inDungeon ? directionSuggestions(prefix) : [];
    default:
      return [];
  }
}

function upgradeSuggestions(prefix: string, state: GameState): Suggestion[] {
  return Object.entries(state.upgrades)
    .filter(([, upgrade]) => normalizeText(upgrade.name).startsWith(prefix))
    .sort(([, left], [, right]) => getUpgradeCost(left) - getUpgradeCost(right))
    .map(([key, upgrade]) => {
      const realCost = getUpgradeCost(upgrade);
      const shownCost = Math.round(realCost);
      const missing = Math.max(0, Math.ceil(realCost - state.coffee));
      const status = missing === 0 ? '✔ alcanza' : `✖ faltan ${formatExact(missing)}`;
      return {
        value: `comprar ${upgradeCommand(key, upgrade.name)}`,
        label: upgrade.name,
        description: `${formatExact(shownCost)} café · ${status}`
      };
    });
}

// Devuelve un alias que `buy` acepta de verdad (algunos nombres llevan ü/tildes
// y no son claves de `UPGRADE_ALIASES`).
function upgradeCommand(key: string, name: string): string {
  const normalizedName = normalizeText(name);
  if (UPGRADE_ALIASES[normalizedName] === key) return normalizedName;
  const alias = Object.keys(UPGRADE_ALIASES)
    .filter(aliasKey => UPGRADE_ALIASES[aliasKey] === key && aliasKey === normalizeText(aliasKey))
    .sort((left, right) => left.length - right.length)[0];
  return alias ?? key;
}

function dungeonSuggestions(prefix: string, state: GameState): Suggestion[] {
  const act = getCurrentAct(state);
  return state.bosses
    .map(boss => {
      const dungeon = getDungeonByKey(boss.dungeon);
      if (!dungeon) return null;
      const alias = getDungeonAlias(dungeon);
      if (prefix && !normalizeText(dungeon.displayName).startsWith(prefix) && !normalizeText(alias).startsWith(prefix)) {
        return null;
      }
      const status = state.defeatedBosses.includes(boss.name)
        ? '✅ completada'
        : boss.act <= act
          ? '✔ disponible'
          : `🔒 Acto ${boss.act}`;
      return {
        value: `explorar ${alias}`,
        label: dungeon.displayName,
        description: status
      };
    })
    .filter((item): item is Suggestion => Boolean(item));
}

function helpSuggestions(prefix: string, state: GameState): Suggestion[] {
  return COMMAND_ENTRIES
    .filter(entry => entry.available(state))
    .filter(entry => !prefix || matchesCommandPrefix(entry, prefix))
    .sort((left, right) => left.visible.localeCompare(right.visible, 'es'))
    .map(entry => ({
      value: `ayuda ${entry.visible}`,
      label: entry.visible,
      description: entry.description
    }));
}

function listSuggestions(prefix: string): Suggestion[] {
  return [
    { value: 'lista mejoras', label: 'mejoras', description: 'Mejoras y costos.' },
    { value: 'lista logros', label: 'logros', description: 'Logros desbloqueados.' }
  ].filter(item => !prefix || normalizeText(item.label).startsWith(prefix));
}

function directionSuggestions(prefix: string): Suggestion[] {
  return [
    { value: 'ir norte', label: 'norte', description: 'Arriba.' },
    { value: 'ir sur', label: 'sur', description: 'Abajo.' },
    { value: 'ir este', label: 'este', description: 'Derecha.' },
    { value: 'ir oeste', label: 'oeste', description: 'Izquierda.' }
  ].filter(item => !prefix || normalizeText(item.label).startsWith(prefix));
}

function matchesCommandPrefix(entry: CommandEntry, prefix: string): boolean {
  return COMMANDS_COMPLETIONS.some(name =>
    name.startsWith(prefix) && resolveCanonical(name) === entry.canonical
  );
}

function toSuggestion(entry: CommandEntry): Suggestion {
  return { value: entry.visible, label: entry.visible, description: entry.description };
}

function thursdayAvailable(state: GameState): boolean {
  return state.thursdayModeUnlocked;
}

function roguelikeAvailable(state: GameState): boolean {
  return state.postGameCompleted || state.roguelikeModeActive;
}

function creditsAvailable(state: GameState): boolean {
  return state.postGameCompleted;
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

function resolveCanonical(command: string): string {
  if (command === 'list' || command === 'lista' || command === 'listar') return 'list';
  if (command === 'mejoras' || command === 'logros') return 'list';
  return COMMAND_ALIASES[command] ?? command;
}

function formatExact(value: number): string {
  const rounded = Math.round(Number.isFinite(value) ? value : 0);
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
