import { describe, expect, it } from 'vitest';
import { createInitialState, type GameState } from '../game-engine/game-engine';
import { buildObjective, formatGoal } from './objective';

function initialState(): GameState {
  return createInitialState();
}

function defeat(state: GameState, ...names: string[]): void {
  state.defeatedBosses.push(...names);
}

describe('buildObjective', () => {
  it('arranca con trabajar, comprar máquina y juntar 3.600 para Damián', () => {
    const view = buildObjective(initialState());

    expect(view.label).toContain('1) trabajar');
    expect(view.label).not.toContain('1) trabajar [hecho]');
    expect(view.label).toContain('2) comprar máquina');
    expect(view.label).toContain('3) juntar 3.600 (0/3.600) → Damián Rebelde');
    expect(view.label).not.toContain('[hecho]');
  });

  it('marca trabajar como hecho y muestra el progreso numérico', () => {
    const state = initialState();
    state.totalCoffee = 40;

    const view = buildObjective(state);

    expect(view.label).toContain('1) trabajar [hecho]');
    expect(view.label).toContain('2) comprar máquina');
    expect(view.label).toContain('3) juntar 3.600 (40/3.600) → Damián Rebelde');
  });

  it('marca comprar máquina como hecho cuando ya se compró', () => {
    const state = initialState();
    state.totalCoffee = 40;
    state.upgrades.upgrade1.owned = 1;

    const view = buildObjective(state);

    expect(view.label).toContain('1) trabajar [hecho]');
    expect(view.label).toContain('2) comprar máquina [hecho]');
    expect(view.label).toContain('3) juntar 3.600 (40/3.600) → Damián Rebelde');
  });

  it('muestra el costo actual de la máquina mientras falta comprarla', () => {
    const view = buildObjective(initialState());

    expect(view.label).toContain('comprar máquina (10 café)');
  });

  it('avanza al jefe del acto siguiente conservando el paso anterior', () => {
    const state = initialState();
    state.totalCoffee = 4500;
    state.upgrades.upgrade1.owned = 1;
    defeat(state, 'Damián Rebelde');

    const view = buildObjective(state);

    expect(view.label).toContain('3) juntar 3.600 → Damián Rebelde [hecho]');
    expect(view.label).toContain('4) juntar 8.100 (4.500/8.100) → Crisis de Arganaraz');
  });

  it('cuando el jefe está disponible indica la mazmorra con su alias', () => {
    const state = initialState();
    state.totalCoffee = 3600;

    const view = buildObjective(state);

    expect(view.label).toContain('3) juntar 3.600 (3.600/3.600) → Damián Rebelde');
    expect(view.label).toContain('explorar sala de reuniones');
  });

  it('cubre los actos intermedios, incluido el paso 6', () => {
    const state = initialState();
    state.totalCoffee = 20_000;
    state.upgrades.upgrade1.owned = 1;
    defeat(
      state,
      'Damián Rebelde',
      'Crisis de Arganaraz',
      'Minion de Lucía'
    );

    const view = buildObjective(state);

    expect(view.steps).toHaveLength(8);
    expect(view.label).toContain('5) juntar 17.100 → Minion de Lucía [hecho]');
    expect(view.label).toContain('6) juntar 27.100 (20.000/27.100) → Sonrisa Inquebrantable');
  });

  it('al completar la campaña muestra el acto final y el progreso', () => {
    const state = initialState();
    state.totalCoffee = 100_000;
    state.upgrades.upgrade1.owned = 1;
    defeat(state, ...state.bosses.map(boss => boss.name));

    const view = buildObjective(state);

    expect(view.label).toContain('Campaña completa');
    expect(view.label).toContain('Acto 6');
    expect(view.label).toContain('(100%)');
  });
});

describe('formatGoal', () => {
  it('usa punto como separador de miles', () => {
    expect(formatGoal(3600)).toBe('3.600');
    expect(formatGoal(17_100)).toBe('17.100');
    expect(formatGoal(40)).toBe('40');
  });
});
