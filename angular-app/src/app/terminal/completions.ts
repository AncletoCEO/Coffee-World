// Candidatos de autocompletado de la terminal.
// TODO(iteración 2): derivar de commands.ts cuando Dev-Coffee unifique el índice de comandos.
import { DUNGEON_ALIASES, UPGRADE_ALIASES } from '../game-engine/content';

export const COMMANDS_COMPLETIONS: readonly string[] = [
  'status',
  'list',
  'buy',
  'work',
  'mail',
  'donate',
  'dungeons',
  'explore',
  'go',
  'map',
  'fight',
  'exit',
  'jueves',
  'blessing',
  'emergency',
  'rogue',
  'risk',
  'safe',
  'endrun',
  'save',
  'load',
  'reset',
  'credits',
  'fixnan',
  'help',
  'story',
  'clear',
  'history'
];

const LIST_TARGETS: readonly string[] = ['upgrades', 'achievements'];

// Estructural a propósito: acepta `GameState` sin depender de su forma completa.
export interface CompletionState {
  readonly upgrades: Readonly<Record<string, unknown>>;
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
      return Object.keys(DUNGEON_ALIASES);
    case 'buy':
      return [...new Set([...Object.keys(UPGRADE_ALIASES), ...Object.keys(state.upgrades)])];
    case 'list':
      return [...LIST_TARGETS];
    default:
      return [];
  }
}

function sortCandidates(candidates: readonly string[]): string[] {
  return [...candidates].sort((left, right) => left.localeCompare(right, 'es'));
}
