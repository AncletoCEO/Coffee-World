import { describe, expect, it } from 'vitest';
import { createInitialState, getPlayerMaxHealth, type GameState } from '../game-engine/game-engine';
import { buildObjective, formatGoal } from './objective';

function initialState(): GameState {
  return createInitialState();
}

function defeat(state: GameState, ...names: string[]): void {
  state.defeatedBosses.push(...names);
}

function withMachine(state: GameState): GameState {
  state.upgrades.upgrade1.owned = 1;
  state.lastWorkTime = 1;
  return state;
}

describe('buildObjective', () => {
  it('O1: arranca con trabajar, comprar la máquina y juntar 3.000', () => {
    const view = buildObjective(initialState());

    expect(view.desktop).toBe('🥅 1/5 Trabajar (0/1) → "work"');
    expect(view.mobile).toBe(view.desktop);
    expect(view.label).toBe(view.desktop);
  });

  it('O2: ya trabajó pero todavía no compró la máquina', () => {
    const state = initialState();
    state.totalCoffee = 40;
    state.lastWorkTime = 1;

    const view = buildObjective(state);

    expect(view.desktop).toBe('🥅 2/5 Comprar la Máquina Verde → "buy machine"');
    expect(view.mobile).toBe(view.desktop);
  });

  it('O3: muestra el total exacto, sin abreviar', () => {
    const state = withMachine(initialState());
    state.totalCoffee = 40;

    const view = buildObjective(state);

    expect(view.desktop).toBe('🥅 3/5 Juntar 3.000 de café total (40/3.000)');
    expect(view.mobile).toBe(view.desktop);
  });

  it('O4: con el jefe disponible y fuera de la mazmorra', () => {
    const state = withMachine(initialState());
    state.totalCoffee = 3000;

    const view = buildObjective(state);

    expect(view.desktop).toBe(
      '🥅 4/5 Explorar la Sala de Reuniones → "explorar sala de reuniones"'
    );
    expect(view.mobile).toBe(view.desktop);
  });

  it('O5: dentro de la mazmorra del acto 1', () => {
    const state = withMachine(initialState());
    state.totalCoffee = 3000;
    state.inDungeon = true;

    const view = buildObjective(state);

    expect(view.desktop).toBe('🥅 5/5 Derrotar a Damián → "pelear"');
    expect(view.mobile).toBe(view.desktop);
  });

  it('O6: acto 2 juntando café para el próximo jefe', () => {
    const state = withMachine(initialState());
    state.totalCoffee = 4500;
    defeat(state, 'Damián Rebelde');

    const view = buildObjective(state);

    expect(view.desktop).toBe(
      '🥅 Acto 2: juntar 8.100 de café (4.500/8.100) → Crisis de Arganaraz en Cafetería Oscura'
    );
    expect(view.mobile).toBe('🥅 Acto 2: juntar 8.100 café (4.500/8.100)');
  });

  it('O7: acto 2 con el jefe disponible y fuera de la mazmorra', () => {
    const state = withMachine(initialState());
    state.totalCoffee = 8100;
    defeat(state, 'Damián Rebelde');

    const view = buildObjective(state);

    expect(view.desktop).toBe(
      '🥅 Acto 2: explorar Cafetería Oscura → "explorar cafetería oscura"'
    );
    expect(view.mobile).toBe(
      '🥅 Acto 2: explorar Cafetería Oscura → "explorar cafetería oscura"'
    );
  });

  it('O8: acto 2 dentro de la mazmorra', () => {
    const state = withMachine(initialState());
    state.totalCoffee = 8100;
    state.inDungeon = true;
    state.currentDungeonKey = 'cafeteriaOscura';
    defeat(state, 'Damián Rebelde');

    const view = buildObjective(state);

    expect(view.desktop).toBe('🥅 Acto 2: derrotar a Crisis de Arganaraz → "pelear"');
    expect(view.mobile).toBe('🥅 Acto 2: derrotar a Crisis de Arganaraz → "pelear"');
  });

  it('al completar la campaña muestra el cierre sin volver a O7', () => {
    const state = withMachine(initialState());
    state.totalCoffee = 100_000;
    defeat(state, ...state.bosses.map(boss => boss.name));

    const view = buildObjective(state);

    expect(view.desktop).toContain('Campaña completa');
    expect(view.desktop).toContain('Acto 6');
    expect(view.desktop).toContain('(100%)');
    expect(view.mobile).toBe(view.desktop);
  });
});

describe('post-jefe en la mazmorra del jefe derrotado', () => {
  it('pide salir para curarse en vez de saltar a Acto 2', () => {
    const state = initialState();
    defeat(state, 'Damián Rebelde');
    state.totalCoffee = 8200;
    state.inDungeon = true;
    state.currentDungeonKey = 'salaReuniones';
    state.playerHealth = 50;

    const view = buildObjective(state);

    expect(view.label).toContain('Salí con "salir" para curarte');
    expect(view.label).not.toContain('Acto 2');
  });
});

describe('formatGoal', () => {
  it('usa punto como separador de miles y no abrevia', () => {
    expect(formatGoal(2400)).toBe('2.400');
    expect(formatGoal(17_100)).toBe('17.100');
    expect(formatGoal(40)).toBe('40');
  });
});

describe('post-jefe', () => {
  it('dentro de la mazmorra con el jefe derrotado pide salir para curarse', () => {
    const state = withMachine(initialState());
    state.totalCoffee = 3000;
    state.inDungeon = true;
    state.currentDungeonKey = 'salaReuniones';
    state.defeatedBosses.push('Damián Rebelde');
    state.playerHealth = 50;

    const view = buildObjective(state);

    expect(view.desktop).toContain('Salí con "salir" para curarte');
    expect(view.desktop).not.toContain('Acto 2');
  });
});

describe('Iteración 1 addendum: paso Trabajar y unificación', () => {
  it('correo no completa Trabajar; el flag worked sí', () => {
    const state = initialState();
    state.totalCoffee = 500;
    state.lastWorkTime = 0;
    expect(buildObjective(state).label).toContain('1/5 Trabajar');

    (state as GameState & { worked?: boolean }).worked = true;
    expect(buildObjective(state).label).toContain('2/5 Comprar');
  });

  it('desktop y mobile usan el mismo modelo de 5 pasos', () => {
    const state = withMachine(initialState());
    state.totalCoffee = 40;
    const view = buildObjective(state);
    expect(view.desktop).toBe(view.mobile);
  });
});

describe('Iteración 1 Design: post-jefe solo con vida baja', () => {
  it('reentrar una mazmorra limpia con vida llena no pide curarse', () => {
    const state = withMachine(initialState());
    state.totalCoffee = 8200;
    state.inDungeon = true;
    state.currentDungeonKey = 'salaReuniones';
    state.defeatedBosses.push('Damián Rebelde');
    state.playerHealth = getPlayerMaxHealth(state);

    const view = buildObjective(state);
    expect(view.label).not.toContain('Salí para curarte');
    expect(view.label).toContain('Salí para continuar');
    expect(view.label).not.toContain('Acto 2');
  });
});
