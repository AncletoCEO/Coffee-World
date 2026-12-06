// Objetivo persistente derivado del estado. Solo presentación: no duplica
// reglas del motor ni escribe en el scrollback.
import {
  formatFridayLevel,
  getCurrentAct,
  getFridayLevelDisplay,
  getPlayerMaxHealth,
  getRequiredFridayPoints,
  isCampaignComplete,
  isFridayActive,
  isThursdayActive,
  type GameState
} from '../game-engine/game-engine';
import {
  POST_GAME_COMPLETION_FRIDAY_LEVEL,
  ROGUELIKE_UNLOCK_FRIDAY_LEVEL,
  ROGUE_EVENTS,
  actByNumber,
  bossDisplayName,
  getDungeonAlias,
  getDungeonByKey,
  type Boss
} from '../game-engine/content';

export interface ObjectiveView {
  readonly desktop: string;
  readonly mobile: string;
  readonly label: string;
}

/**
 * Devuelve el objetivo exacto del copy deck (§3) para desktop y mobile.
 * `label` se mantiene como alias del texto desktop.
 *
 * O7: el objetivo cambia con el modo real. Jueves activo apunta a juntar los
 * puntos del Finde y al próximo nivel; Finde activo apunta al CPS ×3 y su
 * temporizador; post-game apunta a la siguiente meta (100.000, roguelike o
 * créditos) en vez de quedar congelado en el cierre de campaña.
 */
export function buildObjective(state: GameState, now = Date.now()): ObjectiveView {
  const act = getCurrentAct(state);
  const total = formatGoal(state.totalCoffee);
  const machine = state.upgrades['upgrade1'];
  const machineOwned = (machine?.owned ?? 0) > 0;
  // `worked` persistido; `lastWorkTime` cubre saves/tests previos al flag.
  const worked = state.worked || state.lastWorkTime > 0;

  // Post-jefe: si el jefe de esta mazmorra ya cayó, lo prioritario es curarse.
  // Se mantiene por encima de los modos para no romper mazmorra/combate.
  const dungeonBoss = state.currentDungeonKey
    ? state.bosses.find(boss => boss.dungeon === state.currentDungeonKey)
    : undefined;
  if (state.inDungeon && dungeonBoss && state.defeatedBosses.includes(dungeonBoss.name)) {
    if (state.playerHealth < getPlayerMaxHealth(state)) {
      return objective('🏆 Jefe derrotado · Salí con "salir" para curarte');
    }
    return objective('🏆 Jefe derrotado · Salí para continuar');
  }

  if (isFridayActive(state, now)) {
    return objective(fridayObjective(state, now));
  }

  // Post-game: el 100.000 pendiente y las metas que ya superan la guía del
  // Jueves (roguelike activo, nivel máximo) tienen prioridad sobre el reloj.
  if (isCampaignComplete(state)) {
    if (state.totalCoffee < 100000) {
      return objective(postGameObjective(state));
    }
    const special = postGameSpecialObjective(state);
    if (special) return objective(special);
  }

  if (isThursdayActive(state)) {
    return objective(thursdayObjective(state));
  }

  if (isCampaignComplete(state)) {
    return objective(postGameObjective(state));
  }

  const machineName = machine?.name ?? 'Máquina Verde';

  if (act === 1) {
    const boss = bossForAct(state, 1);
    const dungeon = boss ? getDungeonByKey(boss.dungeon) : undefined;
    const dungeonName = dungeon?.displayName ?? 'Sala de Reuniones';
    const alias = dungeon ? getDungeonAlias(dungeon) : 'sala de reuniones';
    const bossShort = boss?.name.split(' ')[0] ?? 'Damián';
    const gate = boss?.spawnAt ?? 3000;
    const gateText = formatGoal(gate);

    if (!worked) {
      return objective('🥅 1/5 Trabajar (0/1) → "work"');
    }
    if (!machineOwned) {
      return objective(`🥅 2/5 Comprar la ${machineName} → "buy machine"`);
    }
    if (state.totalCoffee < gate) {
      return objective(`🥅 3/5 Juntar ${gateText} de café total (${total}/${gateText})`);
    }
    if (state.inDungeon) {
      return objective(`🥅 5/5 Derrotar a ${bossShort} → "pelear"`);
    }
    return objective(`🥅 4/5 Explorar la ${dungeonName} → "explorar ${alias}"`);
  }

  const boss = bossForAct(state, act);
  const dungeon = boss ? getDungeonByKey(boss.dungeon) : undefined;
  const dungeonName = dungeon?.displayName ?? `Acto ${act}`;
  const alias = dungeon ? getDungeonAlias(dungeon) : dungeonName.toLowerCase();
  const bossName = boss ? bossDisplayName(boss) : actByNumber(act).bossName;
  const target = formatGoal(boss?.spawnAt ?? 0);

  if (state.totalCoffee < (boss?.spawnAt ?? 0)) {
    return objectiveSplit(
      `🥅 Acto ${act}: juntar ${target} de café (${total}/${target}) → ${bossName} en ${dungeonName}`,
      `🥅 Acto ${act}: juntar ${target} café (${total}/${target})`
    );
  }
  if (state.inDungeon) {
    return objective(`🥅 Acto ${act}: derrotar a ${bossName} → "pelear"`);
  }
  return objective(`🥅 Acto ${act}: explorar ${dungeonName} → "explorar ${alias}"`);
}

function thursdayObjective(state: GameState): string {
  const level = state.fridayLevel;
  const required = getRequiredFridayPoints(state);
  if (level >= POST_GAME_COMPLETION_FRIDAY_LEVEL) {
    return `🥅 Jueves: sobreviví y juntá ${state.buenFindePoints}/${required} pts · ${formatFridayLevel(level)}`;
  }
  return `🥅 Jueves: sobreviví y juntá ${state.buenFindePoints}/${required} pts para el Finde (nivel ${level} → ${level + 1})`;
}

// (a) Meta de post-game que ya supera la guía del Jueves: una run abierta o el
// nivel máximo (créditos/roguelike). Devuelve null si el Jueves sigue guiando.
function postGameSpecialObjective(state: GameState): string | null {
  if (state.roguelikeModeActive) {
    const event = Math.min(state.roguelikeEventIndex + 1, ROGUE_EVENTS);
    return `🎮 Roguelike: resolvé el evento ${event}/${ROGUE_EVENTS} → "risk" o "safe"`;
  }
  if (state.fridayLevel >= POST_GAME_COMPLETION_FRIDAY_LEVEL) {
    return `🏆 Post-game: ${formatFridayLevel(state.fridayLevel)} · "rogue" para el roguelike o "creditos" para el cierre`;
  }
  return null;
}

function fridayObjective(state: GameState, now: number): string {
  const remaining = Math.max(0, Math.ceil((state.fridayEndTime - now) / 1000));
  const minutes = String(Math.floor(remaining / 60)).padStart(2, '0');
  const seconds = String(remaining % 60).padStart(2, '0');
  return `🍹 Finde ×3 CPS: aprovechá el temporizador (quedan ${minutes}:${seconds}) y producí`;
}

function postGameObjective(state: GameState): string {
  // O8: el hueco real es post-campaña antes de los 100.000 que abren el Jueves.
  if (state.totalCoffee < 100000) {
    const total = formatGoal(state.totalCoffee);
    return `🥅 Post-game: juntá 100.000 de café (${total}/100.000) → Feliz Jueves`;
  }

  const level = state.fridayLevel;
  const display = getFridayLevelDisplay(level);

  // Todavía no arrancó el Jueves Eterno: el siguiente paso es entrar.
  if (state.thursdayTime === 0) {
    return `⏰ Post-game: escribí "jueves" para entrar al Jueves Eterno (nivel ${display} de Finde)`;
  }

  if (level >= ROGUELIKE_UNLOCK_FRIDAY_LEVEL) {
    return `🎮 Post-game: escribí "rogue" para jugar el roguelike (nivel ${display} de Finde)`;
  }

  return `🥅 Post-game: subí al nivel ${ROGUELIKE_UNLOCK_FRIDAY_LEVEL} de Finde para abrir el roguelike (${display}/${ROGUELIKE_UNLOCK_FRIDAY_LEVEL})`;
}

function objective(text: string): ObjectiveView {
  return { desktop: text, mobile: text, label: text };
}

function objectiveSplit(desktop: string, mobile: string): ObjectiveView {
  return { desktop, mobile, label: desktop };
}

function bossForAct(state: GameState, act: number): Boss | undefined {
  return state.bosses.find(boss => boss.act === act);
}

// Separador de miles con punto, estable sin depender del locale del navegador.
export function formatGoal(value: number): string {
  const rounded = Math.round(Number.isFinite(value) ? value : 0);
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
