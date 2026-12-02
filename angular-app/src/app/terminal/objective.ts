// Objetivo persistente derivado del estado. Solo presentación: no duplica
// reglas del motor ni escribe en el scrollback.
import {
  getActProgress,
  getCurrentAct,
  getPendingBoss,
  getUpgradeCost,
  isBossAvailable,
  type GameState
} from '../game-engine/game-engine';
import {
  actByNumber,
  getDungeonAlias,
  getDungeonByKey,
  type Boss
} from '../game-engine/content';

export interface ObjectiveStep {
  readonly number: number;
  readonly text: string;
  readonly done: boolean;
}

export interface ObjectiveView {
  readonly steps: readonly ObjectiveStep[];
  readonly label: string;
}

const BOSS_STEP_OFFSET = 2;

/**
 * Devuelve los pasos del recorrido y la etiqueta lista para mostrar.
 * El primer paso pendiente es el actual; se muestran el anterior y el actual
 * para conservar contexto sin llenar la pantalla.
 */
export function buildObjective(state: GameState): ObjectiveView {
  const machine = state.upgrades['upgrade1'];
  const machineOwned = (machine?.owned ?? 0) > 0;
  const worked = state.totalCoffee > 0 || machineOwned;
  const machineCost = machine ? Math.round(getUpgradeCost(machine)) : 0;

  const steps: ObjectiveStep[] = [
    { number: 1, text: 'trabajar', done: worked },
    {
      number: 2,
      text: machineOwned ? 'comprar máquina' : `comprar máquina (${formatGoal(machineCost)} café)`,
      done: machineOwned
    },
    ...state.bosses
      .slice()
      .sort((left, right) => left.act - right.act)
      .map(boss => buildBossStep(state, boss))
  ];

  const currentIndex = steps.findIndex(step => !step.done);
  if (currentIndex === -1) {
    const act = getCurrentAct(state);
    const progress = Math.round(getActProgress(state) * 100);
    return {
      steps,
      label: `Campaña completa · Acto ${act}: ${actByNumber(act).name} (${progress}%)`
    };
  }

  const current = steps[currentIndex];
  const visible = current.number <= 3
    ? steps.slice(0, 3)
    : steps.slice(currentIndex - 1, currentIndex + 1);

  return { steps, label: visible.map(formatStep).join(' ') };
}

function buildBossStep(state: GameState, boss: Boss): ObjectiveStep {
  const done = state.defeatedBosses.includes(boss.name);
  const number = boss.act + BOSS_STEP_OFFSET;
  const goal = formatGoal(boss.spawnAt);

  if (done) {
    return { number, text: `juntar ${goal} → ${boss.name}`, done: true };
  }

  const current = Math.min(state.totalCoffee, boss.spawnAt);
  const progress = `(${formatGoal(current)}/${goal})`;
  const pending = getPendingBoss(state);
  const available = pending?.name === boss.name || isBossAvailable(state, boss);
  const dungeon = getDungeonByKey(boss.dungeon);
  const where = available && dungeon ? ` (explorar ${getDungeonAlias(dungeon)})` : '';

  return {
    number,
    text: `juntar ${goal} ${progress} → ${boss.name}${where}`,
    done: false
  };
}

function formatStep(step: ObjectiveStep): string {
  return `${step.number}) ${step.text}${step.done ? ' [hecho]' : ''}`;
}

// Separador de miles con punto, estable sin depender del locale del navegador.
export function formatGoal(value: number): string {
  const rounded = Math.round(Number.isFinite(value) ? value : 0);
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
