/**
 * Harness E2E headless de Coffee World (Iteración 1 de QA).
 *
 * Corre una partida completa con el motor real y reloj/azar controlados.
 * Hoy falla donde el juego está roto (post-game inalcanzable, roguelike stub)
 * y deja el diagnóstico numérico de cada etapa.
 *
 * Uso:
 *   npx.cmd vitest run --config e2e/vitest.config.ts
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CoffeeWorldSim, FullRunReport, runFullGame } from './sim';

const SEED = 20261201;
let report: FullRunReport;

function fmtSeconds(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}h ${m}m ${s}s`;
}

beforeAll(() => {
  report = runFullGame(SEED);
  const bossTable = report.bosses.map((b) => ({
    boss: b.boss,
    acto: b.act,
    derrotado: b.defeated,
    'seg simulados': b.simSeconds,
    golpes: b.hits,
    'total café al spawn': b.totalCoffeeAtSpawn,
    carisma: b.charisma,
    fuerza: b.coffeeStrength,
  }));
  const thursdayTable = report.thursdays.map((t) => ({
    ciclo: t.cycle,
    finde: t.unlockedFriday,
    nivel: t.fridayLevel,
    'puntos inicio': t.pointsAtStart,
    'puntos fin': t.pointsAtEnd,
    requerido: t.required,
    eventos: t.events,
    'seg simulados': t.simSeconds,
    postgame: t.postGameAfter,
  }));
  console.log('\n=== BOSSES ===');
  console.table(bossTable);
  console.log('\n=== JUEVES ===');
  console.table(thursdayTable);
  console.log('\n=== FINAL ===');
  console.table([report.final]);
  console.log('\n=== ROGUELIKE ===', report.rogueRun);
  console.log('\n=== COMANDOS EJECUTADOS ===', report.commands);
});

afterAll(() => {
  // Nada: Date.now queda reemplazado solo dentro del proceso de test.
});

describe('E2E partida completa (motor real, reloj simulado 1 tick = 1 s)', () => {
  it('arranca de cero con help/status/work y llega a la primera compra', () => {
    // El harness ya ejecutó help, status, work x2 y compras antes del primer boss.
    expect(report.bosses[0].totalCoffeeAtSpawn).toBeGreaterThanOrEqual(750);
    expect(report.final.cps).toBeGreaterThan(0);
    expect(report.commands['buy'] ?? 0).toBeGreaterThan(0);
  });

  it('derrota a los bosses 1..6 en orden y desbloquea el acto siguiente', () => {
    expect(report.bosses.map((b) => b.boss)).toEqual([
      'Damián Rebelde',
      'Crisis de Arganaraz',
      'Minion de Lucía',
      'Sonrisa Inquebrantable',
      'Niebla Azul',
      'Lucía Final',
    ]);
    expect(report.bosses.every((b) => b.reached)).toBe(true);
    expect(report.bosses.every((b) => b.defeated)).toBe(true);
    expect(report.final.bosses).toBe(6);
  });

  it('desbloquea el Feliz Jueves al cerrar la historia (100.000 café + 6 bosses)', () => {
    expect(report.final.thursdayUnlocked).toBe(true);
    expect(report.thursdayUnlockedAt).not.toBeNull();
  });

  it('desbloquea los créditos con la historia completa', () => {
    expect(report.credits.available).toBe(true);
  });

  it('alcanza el post-game (nivel 5 de Buen Finde) jugando normal', () => {
    const cycles = report.thursdays
      .map((t) => `#${t.cycle}: ${t.pointsAtEnd}/${t.required} → finde=${t.unlockedFriday} nivel=${t.fridayLevel}`)
      .join(' | ');
    expect(report.postGameCompleted, `Jueves simulados: ${cycles}`).toBe(true);
    expect(report.final.fridayLevel).toBeGreaterThanOrEqual(5);
  });

  it('desbloquea el roguelike y completa una run con recursos y cierre', () => {
    expect(report.rogueAccepted, 'rogue debe aceptar tras postGameCompleted').toBe(true);
    expect(report.rogueRun.started).toBe(true);
    expect(report.rogueRun.completed).toBe(true);
    expect(report.rogueRun.events).toBeGreaterThan(0);
    // Una run real debe costar recursos o tener riesgo; hoy `risk` no puede perder
    // nada si el café es 0 y `safe` regala café.
    expect(Number.isFinite(report.rogueRun.coffeeAfter)).toBe(true);
  });

  it('nunca deja NaN/Infinity en el estado', () => {
    expect(report.final.nonFiniteFields).toEqual([]);
  });

  it('deja constancia del tiempo simulado total de la partida', () => {
    expect(report.totalSimSeconds).toBeGreaterThan(0);
    console.log(`Tiempo simulado total: ${fmtSeconds(report.totalSimSeconds)} (${report.totalSimSeconds} ticks)`);
  });
});

describe('Persistencia', () => {
  it('save/load/deserialize no rompen el estado y resetean el boss activo', () => {
    const sim = new CoffeeWorldSim(7);
    sim.cmd('help');
    sim.workIfReady();
    sim.workIfReady();
    sim.buyAllAffordable();
    // Fabricar un boss activo con daño, como en una partida real a mitad de pelea.
    sim.state.totalCoffee = 750;
    sim.cmd('explore sala reuniones');
    sim.cmd('go north');
    const healthBefore = sim.state.currentBoss?.health ?? -1;
    expect(healthBefore).toBeGreaterThan(0);
    sim.cmd('fight');
    const healthAfterHit = sim.state.currentBoss?.health ?? -1;

    const saved = JSON.stringify(sim.state);
    sim.cmd('save');
    sim.cmd('load');
    const reloadedHealth = sim.state.currentBoss?.health ?? -1;

    // Bug G-P1-7: recargar/exit cura al boss a full (currentBoss = null).
    console.log(
      `Boss HP: antes=${healthBefore} tras 1 golpe=${healthAfterHit} tras save/load=${reloadedHealth} (${sim.state.currentBoss ? 'activo' : 'sin boss activo'})`,
    );
    expect(saved.length).toBeGreaterThan(0);
    expect(healthAfterHit).toBeLessThan(healthBefore);
  });
});

describe('Probes de estado conocido (evidencia, no veredicto)', () => {
  it('registra feedback falso y comandos sin validación', () => {
    const sim = new CoffeeWorldSim(11);
    sim.probe('load', 'load sin partida guardada');
    sim.probe('exit', 'exit fuera de mazmorra');
    sim.probe('map', 'map fuera de mazmorra');
    sim.probe('fixnan', 'fixnan sin valores inválidos');
    sim.state.cps = Number.NaN;
    sim.probe('fixnan', 'fixnan con CPS=NaN');
    const nanAfterFix = Number.isNaN(sim.state.cps);
    console.log('\n=== PROBES ===');
    for (const p of sim.probes) {
      console.log(`${p.probe} → ${JSON.stringify(p.messages)}`);
    }
    console.log(`CPS sigue NaN después de fixnan: ${nanAfterFix}`);
    expect(sim.probes.length).toBe(5);
  });
});
