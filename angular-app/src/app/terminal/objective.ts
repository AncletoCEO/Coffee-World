// Objetivo persistente derivado del estado. Solo presentación: no duplica
// reglas del motor ni escribe en el scrollback.
import {
  getCurrentAct,
  getUpgradeCost,
  type GameState
} from '../game-engine/game-engine';
import {
  actByNumber,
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

  // Post-jefe: si el jefe de esta mazmorra ya cayó, lo prioritario es curarse.
  const dungeonBoss = state.currentDungeonKey
    ? state.bosses.find(boss => boss.dungeon === state.currentDungeonKey)
    : undefined;
  if (state.inDungeon && dungeonBoss && state.defeatedBosses.includes(dungeonBoss.name)) {
    const label = '🏆 Jefe derrotado · Salí con "salir" para curarte';
    return { desktop: label, mobile: label, label };
  }

  if (state.defeatedBosses.length >= state.bosses.length) {
    const complete = `🏆 Campaña completa · Acto ${act}: ${actByNumber(act).name} (100%)`;
    return { desktop: complete, mobile: complete, label: complete };
  }

  const machine = state.upgrades['upgrade1'];
  const machineOwned = (machine?.owned ?? 0) > 0;
  const machineName = machine?.name ?? 'Máquina Verde';
  const machineCost = machine ? Math.round(getUpgradeCost(machine)) : 10;

  if (act === 1) {
    const boss = bossForAct(state, 1);
    const dungeon = boss ? getDungeonByKey(boss.dungeon) : undefined;
    const dungeonName = dungeon?.displayName ?? 'Sala de Reuniones';
    const alias = dungeon ? getDungeonAlias(dungeon) : 'sala de reuniones';
    const bossShort = boss?.name.split(' ')[0] ?? 'Damián';

    if (state.totalCoffee === 0) {
      return objective(
        `🥅 Objetivo: 1) Trabajar (0/1) · 2) Comprar la ${machineName} (${formatGoal(machineCost)} café) · 3) Juntar 3.600 de café total → ${bossShort}`,
        `🥅 1/5 Trabajar (0/1) → "work"`
      );
    }

    if (!machineOwned) {
      return objective(
        `🥅 Objetivo: 1) Trabajar ✔ · 2) Comprar la ${machineName} (${formatGoal(machineCost)} café) · 3) Juntar 3.600 de café total → ${bossShort}`,
        `🥅 2/5 Comprar la ${machineName} → "buy machine"`
      );
    }

    if (state.totalCoffee < 3600) {
      return objective(
        `🥅 Objetivo: 1) Trabajar ✔ · 2) Comprar la ${machineName} ✔ · 3) Juntar 3.600 de café total (${total}/3.600) → ${bossShort}`,
        `🥅 3/5 Juntar 3.600 de café total (${total}/3.600)`
      );
    }

    if (state.inDungeon) {
      return objective(
        `🥅 Objetivo: 4) Explorar la ${dungeonName} ✔ · 5) Derrotar a ${bossShort} → "pelear"`,
        `🥅 5/5 Derrotar a ${bossShort} → "pelear"`
      );
    }

    return objective(
      `🥅 Objetivo: 3) Juntar 3.600 de café total ✔ · 4) Explorar la ${dungeonName} → "explorar ${alias}"`,
      `🥅 4/5 Explorar la ${dungeonName} → "explorar ${alias}"`
    );
  }

  const boss = bossForAct(state, act);
  const dungeon = boss ? getDungeonByKey(boss.dungeon) : undefined;
  const dungeonName = dungeon?.displayName ?? `Acto ${act}`;
  const alias = dungeon ? getDungeonAlias(dungeon) : dungeonName.toLowerCase();
  const bossName = boss?.name ?? actByNumber(act).bossName;
  const target = formatGoal(boss?.spawnAt ?? 0);

  if (state.totalCoffee < (boss?.spawnAt ?? 0)) {
    return objective(
      `🥅 Acto ${act}: juntar ${target} de café (${total}/${target}) → ${bossName} en ${dungeonName}`,
      `🥅 Acto ${act}: juntar ${target} café (${total}/${target})`
    );
  }

  if (state.inDungeon && state.currentDungeonKey === boss?.dungeon) {
    return objective(
      `🥅 Acto ${act}: derrotar a ${bossName} → "pelear"`,
      `🥅 Acto ${act}: derrotar a ${bossName} → "pelear"`
    );
  }

  return objective(
    `🥅 Acto ${act}: explorar ${dungeonName} → "explorar ${alias}"`,
    `🥅 Acto ${act}: explorar ${dungeonName} → "explorar ${alias}"`
  );
}

function objective(desktop: string, mobile: string): ObjectiveView {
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
