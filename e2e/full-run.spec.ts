/**
 * Harness E2E headless de Coffee World (Iteración 1 de QA).
 *
 * Corre una partida completa con el motor real y reloj/azar controlados.
 * Las aserciones son sobre ESTADO del motor (nunca sobre copy), así que siguen
 * siendo válidas cuando Design cambia textos o Dev implementa G-P0-1/G-P0-3.
 *
 * Hoy falla donde el juego está roto (post-game, roguelike, persistencia de
 * boss y `load` sin partida) y deja el diagnóstico numérico de cada etapa.
 *
 * Uso:
 *   npx.cmd vitest run --config e2e/vitest.config.ts
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { ACTS, DIALOGUES, FRIDAY_THRESHOLDS, INITIAL_BOSSES, MONSTER_DAMAGE_FACTOR, MONSTER_DAMAGE_MIN, POST_GAME_COMPLETION_FRIDAY_LEVEL, SAVE_VERSION, THURSDAY_EVENTS, THURSDAY_HOUR_POINTS, THURSDAY_POINT_RETENTION_RATIO, THURSDAY_TICK_SECONDS, createDungeons } from '../angular-app/src/app/game-engine/content';
import { applyOfflineProgress, deserializeState, getPlayerMaxHealth, getRequiredFridayPoints, getThursdayClock, serializeState } from '../angular-app/src/app/game-engine/game-engine';
import { CoffeeWorldSim, FullRunReport, runFullGame } from './sim';

const SEED = 20261201;
const LAST_ACT = ACTS[ACTS.length - 1];
let report: FullRunReport;

function fmtSeconds(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}h ${m}m ${s}s`;
}

beforeAll(() => {
  report = runFullGame(SEED);
  console.log('\n=== BOSSES ===');
  console.table(
    report.bosses.map((b) => ({
      boss: b.boss,
      acto: b.act,
      derrotado: b.defeated,
      'seg simulados': b.simSeconds,
      golpes: b.hits,
      'total café al spawn': b.totalCoffeeAtSpawn,
      carisma: b.charisma,
      fuerza: b.coffeeStrength,
    })),
  );
  console.log('\n=== JUEVES ===');
  console.table(
    report.thursdays.map((t) => ({
      ciclo: t.cycle,
      finde: t.unlockedFriday,
      nivel: t.fridayLevel,
      'puntos inicio': t.pointsAtStart,
      'puntos fin': t.pointsAtEnd,
      requerido: t.required,
      eventos: t.events,
      'seg simulados': t.simSeconds,
      postgame: t.postGameAfter,
    })),
  );
  console.log('\n=== FINAL ===');
  console.table([report.final]);
  console.log('\n=== ROGUELIKE ===', report.rogueRun);
  console.log('\n=== COMANDOS EJECUTADOS ===', report.commands);
});

describe('E2E partida completa (motor real, reloj simulado 1 tick = 1 s)', () => {
  it('arranca de cero con help/status/work y llega a la primera compra', () => {
    expect(report.bosses[0].totalCoffeeAtSpawn).toBeGreaterThanOrEqual(INITIAL_BOSSES[0].spawnAt);
    expect(report.final.cps).toBeGreaterThan(0);
    expect(report.commands['buy'] ?? 0).toBeGreaterThan(0);
  });

  it('derrota a los bosses 1..6 en orden y desbloquea el acto siguiente', () => {
    expect(report.bosses.map((b) => b.boss)).toEqual(INITIAL_BOSSES.map((b) => b.name));
    expect(report.bosses.every((b) => b.reached)).toBe(true);
    expect(report.bosses.every((b) => b.defeated)).toBe(true);
    expect(report.final.bosses).toBe(INITIAL_BOSSES.length);
    expect(report.final.achievementKeys).toContain('Leyenda Cafetera');
  });

  it('desbloquea el Feliz Jueves al cerrar la historia', () => {
    expect(report.final.bosses).toBe(report.final.bossCount);
    expect(report.final.totalCoffee).toBeGreaterThanOrEqual(LAST_ACT.end);
    expect(report.final.thursdayUnlocked).toBe(true);
    expect(report.thursdayUnlockedAt).not.toBeNull();
  });

  it('desbloquea los créditos con la historia completa', () => {
    // Requisito de estado; el texto y la cantidad de líneas son de Design (G-P1-15).
    expect(report.final.bosses).toBe(report.final.bossCount);
    expect(report.final.totalCoffee).toBeGreaterThanOrEqual(LAST_ACT.end);
    expect(report.credits.lineCount).toBeGreaterThan(0);
  });

  it('alcanza el post-game (nivel 5 de Buen Finde) jugando normal', () => {
    const cycles = report.thursdays
      .map((t) => `#${t.cycle}: ${t.pointsAtEnd}/${t.required} → finde=${t.unlockedFriday} nivel=${t.fridayLevel}`)
      .join(' | ');
    expect(report.postGameCompleted, `Jueves simulados: ${cycles}`).toBe(true);
    expect(report.final.fridayLevel).toBeGreaterThanOrEqual(POST_GAME_COMPLETION_FRIDAY_LEVEL);
  });

  it('desbloquea el roguelike y completa una run con victoria (solo estado)', () => {
    const rogue = report.rogueRun;
    expect(rogue.accepted, 'rogue debe aceptar tras postGameCompleted').toBe(true);
    expect(rogue.activeAfterEnter).toBe(true);
    expect(rogue.runsAfterEnter).toBeGreaterThan(0);
    // G-P0-3: entrar no paga bonus; se paga al cerrar con victoria.
    expect(rogue.bonusAfterEnter).toBe(rogue.bonusBefore);
    expect(rogue.eventsPlayed).toBe(5);
    expect(rogue.eventIndex).toBe(5);
    expect(rogue.autoClosed).toBe(true);
    expect(rogue.wins).toBe(1);
    expect(rogue.bonusAfter).toBeGreaterThan(rogue.bonusBefore);
    // Anti-farmeo: 10 × (entrar + retirarse) no acredita victorias ni bonus.
    expect(rogue.farmWins).toBe(rogue.wins);
    expect(rogue.farmBonus).toBe(rogue.bonusAfter);
  });

  it('nunca deja NaN/Infinity en el estado', () => {
    expect(report.final.nonFiniteFields).toEqual([]);
  });

  it('deja constancia del tiempo simulado total de la partida', () => {
    expect(report.totalSimSeconds).toBeGreaterThan(0);
    console.log(`Tiempo simulado total: ${fmtSeconds(report.totalSimSeconds)} (${report.totalSimSeconds} ticks)`);
  });
});

describe('Persistencia (serializeState/deserializeState reales)', () => {
  /** Deja al jugador en la casilla del boss 1 con un golpe pegado. */
  function simMidBossFight(): { sim: CoffeeWorldSim; healthAfterHit: number } {
    const sim = new CoffeeWorldSim(7);
    sim.cmd('help');
    sim.workIfReady();
    sim.workIfReady();
    sim.buyAllAffordable();
    sim.state.totalCoffee = INITIAL_BOSSES[0].spawnAt;
    sim.state.coffee = 100;
    sim.cmd(`explore sala reuniones`);
    sim.cmd('go north');
    expect(sim.state.currentBoss?.name).toBe(INITIAL_BOSSES[0].name);
    sim.cmd('fight');
    const healthAfterHit = sim.state.currentBoss?.health ?? -1;
    expect(healthAfterHit).toBeLessThan(INITIAL_BOSSES[0].maxHealth);
    return { sim, healthAfterHit };
  }

  it('save → load conserva progreso, upgrades y saveVersion', () => {
    const { sim } = simMidBossFight();
    try {
      const totalBefore = sim.state.totalCoffee;
      const upgradesBefore = Object.values(sim.state.upgrades).reduce((sum, u) => sum + u.owned, 0);
      sim.cmd('save');
      const saved = serializeState(sim.state);
      sim.cmd('load');
      expect(sim.state.totalCoffee).toBe(totalBefore);
      expect(Object.values(sim.state.upgrades).reduce((sum, u) => sum + u.owned, 0)).toBe(upgradesBefore);
      expect(sim.state.saveVersion).toBe(SAVE_VERSION);
      expect(deserializeState(saved).totalCoffee).toBe(totalBefore);
    } finally {
      sim.dispose();
    }
  });

  it('G-P1-7: recargar a mitad de boss conserva el daño acumulado', () => {
    const { sim, healthAfterHit } = simMidBossFight();
    try {
      sim.cmd('save');
      sim.cmd('load');
      // Volver a entrar y pisar `B`: la vida debe seguir donde quedó.
      sim.cmd('explore sala reuniones');
      sim.cmd('go north');
      const healthAfterReload = sim.state.currentBoss?.health ?? -1;
      console.log(`Boss HP: ${INITIAL_BOSSES[0].maxHealth} → ${healthAfterHit} (1 golpe) → ${healthAfterReload} (tras save/load)`);
      expect(healthAfterReload).toBe(healthAfterHit);
    } finally {
      sim.dispose();
    }
  });

  it('G-P1-6: load sin partida guardada no reporta éxito', () => {
    const sim = new CoffeeWorldSim(11);
    try {
      expect(sim.hasSavedGame()).toBe(false);
      const loadResult = sim.cmdResult('load');
      expect(loadResult.load, 'load no debe pedir cargar si no hay save').toBeFalsy();
    } finally {
      sim.dispose();
    }
  });

  it('load con partida guardada sí pide cargar', () => {
    const sim = new CoffeeWorldSim(13);
    try {
      sim.cmd('save');
      expect(sim.hasSavedGame()).toBe(true);
      expect(sim.cmdResult('load').load).toBe(true);
    } finally {
      sim.dispose();
    }
  });

  it('migra un save de versión anterior al SAVE_VERSION actual sin perder progreso', () => {
    const sim = new CoffeeWorldSim(17);
    try {
      sim.workIfReady();
      sim.workIfReady();
      sim.state.totalCoffee = 5000;
      sim.state.buenFindePoints = 750;
      sim.state.fridayLevel = 2;
      const payload = JSON.parse(serializeState(sim.state));
      // Save viejo: versión anterior y sin los campos que agrega el post-game.
      payload.saveVersion = SAVE_VERSION - 1;
      delete payload.roguelikeWins;
      delete payload.roguelikeEventIndex;
      delete payload.roguelikeResource;
      const migrated = deserializeState(JSON.stringify(payload));
      expect(migrated.saveVersion).toBe(SAVE_VERSION);
      expect(migrated.totalCoffee).toBe(5000);
      expect(migrated.buenFindePoints).toBe(750);
      expect(migrated.fridayLevel).toBe(2);
      expect(migrated.roguelikeWins ?? 0).toBe(0);
      expect(migrated.roguelikeEventIndex ?? 0).toBe(0);
    } finally {
      sim.dispose();
    }
  });
});

describe('Motor — fixes de la iteración 1 (G-P1-8, G-P0-4, G-P0-2/G-P1-11)', () => {
  it('G-P1-8: el monstruo conserva la vida por tile y no se ataca desde lejos', () => {
    const sim = new CoffeeWorldSim(19);
    try {
      const dungeon = createDungeons()['salaReuniones'];
      const monster = dungeon.monsters['M'];
      // Ubicar la casilla M en el mapa real, sin hardcodear nombre ni posición.
      const map = sim.state.dungeonMaps['salaReuniones'];
      let monsterTile = { x: -1, y: -1 };
      map.forEach((row, y) => row.forEach((tile, x) => {
        if (tile === 'M' && monsterTile.x < 0) monsterTile = { x, y };
      }));
      expect(monsterTile.x).toBeGreaterThanOrEqual(0);

      sim.state.totalCoffee = INITIAL_BOSSES[0].spawnAt;
      sim.state.charisma = 10;
      sim.cmd('explore sala reuniones');
      const dx = monsterTile.x - sim.state.playerPos.x;
      const dy = monsterTile.y - sim.state.playerPos.y;
      const direction = dx === 1 ? 'east' : dx === -1 ? 'west' : dy === 1 ? 'south' : 'north';
      sim.cmd(`go ${direction}`);
      expect(sim.state.currentMonster?.name).toBe(monster.name);

      sim.cmd('fight');
      const expectedDamage = Math.max(
        MONSTER_DAMAGE_MIN,
        Math.floor((sim.state.charisma + sim.state.coffeeStrength) * MONSTER_DAMAGE_FACTOR),
      );
      const healthAfterHit = sim.state.currentMonster?.health ?? -1;
      expect(healthAfterHit).toBe(monster.health - expectedDamage);

      // Salir del tile por la misma dirección por la que se entró (siempre transitable).
      const exitDirection =
        direction === 'east' ? 'west' : direction === 'west' ? 'east' : direction === 'north' ? 'south' : 'north';
      sim.cmd(`go ${exitDirection}`);
      expect(sim.state.currentMonster).toBeNull();
      const healthWhileAway = sim.state.currentMonster?.health ?? -1;
      expect(healthWhileAway).toBe(-1);

      sim.cmd(`go ${direction}`); // vuelve al mismo tile
      expect(sim.state.currentMonster?.health).toBe(healthAfterHit);
    } finally {
      sim.dispose();
    }
  });

  it('G-P0-4: el guion imprime el mensaje completo y `story N` lo relee', () => {
    const sim = new CoffeeWorldSim(23);
    try {
      sim.state.totalCoffee = 50;
      sim.state.coffee = 0;
      const narrated = sim.tick(1);
      const dialogue = DIALOGUES[1];
      expect(narrated.join('\n')).toContain(dialogue.title);
      expect(narrated.join('\n')).toContain(dialogue.message);

      const listed = sim.cmd('story');
      expect(listed.join('\n')).toContain('GUION DESBLOQUEADO');
      expect(listed.join('\n')).toContain(dialogue.title);

      const read = sim.cmd('story 2');
      expect(read.join('\n')).toContain(dialogue.message);
      expect(read.join('\n')).toContain(`Narrador: ${dialogue.narrator}`);
    } finally {
      sim.dispose();
    }
  });

  it('G-P0-2/G-P1-11: 1.800 ticks de 30 s, nivel 0 desbloquea Finde y nivel 4 falla por umbral', () => {
    const sim = new CoffeeWorldSim(29);
    try {
      sim.state.thursdayModeUnlocked = true;
      const panel = sim.cmd('jueves');
      expect(panel.join('\n')).toContain('FELIZ JUEVES');
      expect(panel.join('\n')).toContain('Buen Finde:');
      expect(getThursdayClock(sim.state)).toBe('09:00');

      const expectedTicks = (86400 - 32400) / THURSDAY_TICK_SECONDS;
      const cycle = sim.playThursdayCycle(1);
      expect(cycle.simSeconds).toBe(expectedTicks);
      expect(cycle.simSeconds).toBe(1800);
      // §2.2: 15 h × 250 = 3.750 puntos base > umbral nivel 0 (1.000).
      expect(cycle.pointsAtEnd).toBe(0); // se resetea al desbloquear Finde
      expect(cycle.unlockedFriday).toBe(true);
      expect(sim.state.fridayLevel).toBe(1);
      expect(sim.state.fridayUnlocked).toBe(true);
    } finally {
      sim.dispose();
    }

    // Escenario de fallo real: nivel 4 (umbral 4.200), sin eventos aleatorios ni compras.
    // 3.750 base + 90 del Mail del Jefe inicial (POS-3/POS-4, siempre presente) < 4.200 → no
    // desbloquea y retiene el 30 %.
    const failing = new CoffeeWorldSim(31);
    try {
      failing.disableThursdayEvents = true;
      failing.state.thursdayModeUnlocked = true;
      failing.state.fridayLevel = 4;
      failing.state.buenFindePoints = 0;
      failing.state.thursdayHoursScored = 0;
      const required = FRIDAY_THRESHOLDS[4];
      expect(getRequiredFridayPoints(failing.state)).toBe(required);
      failing.cmd('jueves');

      const failedCycle = failing.playThursdayCycle(1);
      expect(failedCycle.simSeconds).toBe(1800);
      expect(failedCycle.required).toBe(required);
      expect(failedCycle.unlockedFriday).toBe(false);
      expect(failing.state.fridayUnlocked).toBe(false);
      expect(failing.state.fridayLevel).toBe(4);
      expect(failing.state.thursdayTime).toBe(32400);
      const initialMail = THURSDAY_EVENTS.find(event => event.name === 'Mail del Jefe');
      expect(initialMail).toBeDefined();
      expect(failedCycle.pointsAtEnd).toBe(
        Math.floor(
          (15 * THURSDAY_HOUR_POINTS + (initialMail?.points ?? 0)) * THURSDAY_POINT_RETENTION_RATIO,
        ),
      );
      expect(failedCycle.pointsAtEnd).toBe(1152);
    } finally {
      failing.dispose();
    }
  });
});

describe('Iteración 2 — combate, offline y alias ES', () => {
  it('alias ES ejecutan las mismas acciones', () => {
    const sim = new CoffeeWorldSim(43);
    try {
      const help = sim.cmd('ayuda');
      expect(help.length).toBeGreaterThan(5);

      const coffeeBefore = sim.state.coffee;
      sim.cmd('trabajar');
      expect(sim.state.coffee - coffeeBefore).toBe(20);
      sim.cmd('comprar maquina');
      expect(sim.state.upgrades['upgrade1'].owned).toBe(1);
      expect(sim.cmd('estado').join('\n')).toContain('Café disponible:');
      expect(sim.cmd('mazmorras').length).toBeGreaterThan(0);

      sim.cmd('explorar sala de reuniones');
      expect(sim.state.inDungeon).toBe(true);
      sim.cmd('pelear'); // sin enemigo todavía: solo valida el alias
      expect(sim.cmd('historial').join('\n')).toContain('ayuda');
      expect(sim.cmdResult('guardar').save).toBe(true);
      expect(sim.cmdResult('cargar').load).toBe(true);
      expect(sim.cmdResult('limpiar').clearLog).toBe(true);
      expect(sim.cmd('creditos').join(' ')).toContain('desbloquean');
    } finally {
      sim.dispose();
    }
  });

  it('progreso offline: 50% del CPS, tope por jefe, 30 min con jefe disponible y mínimo 60 s', () => {
    const sim = new CoffeeWorldSim(47);
    try {
      sim.state.cps = 10;
      sim.state.coffee = 0;
      sim.state.totalCoffee = 0;
      sim.state.lastSeen = sim.now - 2 * 3600 * 1000;
      const messages = applyOfflineProgress(sim.state, sim.now);
      // O2: el crédito no puede saltear el gate del primer jefe (3.000).
      expect(sim.state.coffee).toBe(3000);
      expect(messages.join('\n')).toContain('50% del CPS');

      const beforeCap = sim.state.coffee;
      sim.state.totalCoffee = 3000; // jefe ya disponible: tope de 30 min
      sim.state.lastSeen = sim.now - 20 * 3600 * 1000;
      const availableMessages = applyOfflineProgress(sim.state, sim.now);
      expect(sim.state.coffee - beforeCap).toBe(10 * 0.5 * 30 * 60);
      expect(availableMessages.join('\n')).toContain('30 min porque el próximo jefe ya está disponible');

      const beforeShort = sim.state.coffee;
      sim.state.lastSeen = sim.now - 30 * 1000;
      expect(applyOfflineProgress(sim.state, sim.now)).toEqual([]);
      expect(sim.state.coffee).toBe(beforeShort);
    } finally {
      sim.dispose();
    }
  });

  it('combate: la derrota expulsa, restaura la vida y reinicia el daño del jefe', () => {
    const sim = new CoffeeWorldSim(53);
    try {
      const boss = INITIAL_BOSSES[0];
      sim.state.totalCoffee = boss.spawnAt;
      sim.cmd('explorar sala de reuniones');
      sim.cmd('ir norte');
      expect(sim.state.currentBoss?.name).toBe(boss.name);

      sim.state.playerHealth = 1;
      sim.cmd('pelear');
      expect(sim.state.inDungeon).toBe(false);
      expect(sim.state.currentBoss).toBeNull();
      expect(sim.state.playerHealth).toBe(getPlayerMaxHealth(sim.state));
      const bossAfter = sim.state.bosses.find((b) => b.name === boss.name)?.health ?? -1;
      expect(bossAfter).toBe(boss.maxHealth);
      expect(sim.state.defeatedBosses).not.toContain(boss.name);
    } finally {
      sim.dispose();
    }
  });
});

describe('Probes de estado conocido (evidencia, no veredicto)', () => {
  it('registra feedback falso y comandos sin validación', () => {
    const sim = new CoffeeWorldSim(11);
    try {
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
      expect(sim.probes.length).toBe(4);
    } finally {
      sim.dispose();
    }
  });
});
