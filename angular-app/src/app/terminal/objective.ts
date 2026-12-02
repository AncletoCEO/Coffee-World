// Objetivo persistente derivado del estado. Solo presentación: no duplica
// reglas del motor ni escribe en el scrollback.
import {
  getCurrentAct,
  getPlayerMaxHealth,
  getUpgradeCost,
  type GameState
} from '../game-engine/game-engine';
import {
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
 */
export function buildObjective(state: GameState): ObjectiveView {
  const act = getCurrentAct(state);
  const total = formatGoal(state.totalCoffee);
  const machine = state.upgrades['upgrade1'];
  const machineOwned = (machine?.owned ?? 0) > 0;
  // `worked` persistido; `lastWorkTime` cubre saves/tests previos al flag.
  const worked = state.worked || state.lastWorkTime > 0;

  // Post-jefe: si el jefe de esta mazmorra ya cayó, lo prioritario es curarse.
  const dungeonBoss = state.currentDungeonKey
    ? state.bosses.find(boss => boss.dungeon === state.currentDungeonKey)
    : undefined;
  if (state.inDungeon && dungeonBoss && state.defeatedBosses.includes(dungeonBoss.name)) {
    if (state.playerHealth < getPlayerMaxHealth(state)) {
      return objective('🏆 Jefe derrotado · Salí con "salir" para curarte');
    }
    return objective('🏆 Jefe derrotado · Salí para continuar');
  }

  if (state.defeatedBosses.length >= state.bosses.length) {
    return objective(`🏆 Campaña completa · Acto ${act}: ${actByNumber(act).name} (100%)`);
  }

  const machineName = machine?.name ?? 'Máquina Verde';

  if (act === 1) {
    const boss = bossForAct(state, 1);
    const dungeon = boss ? getDungeonByKey(boss.dungeon) : undefined;
    const dungeonName = dungeon?.displayName ?? 'Sala de Reuniones';
    const alias = dungeon ? getDungeonAlias(dungeon) : 'sala de reuniones';
    const bossShort = boss?.name.split(' ')[0] ?? 'Damián';
    const gate = boss?.spawnAt ?? 2400;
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
