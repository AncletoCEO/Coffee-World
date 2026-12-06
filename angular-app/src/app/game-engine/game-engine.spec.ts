import { describe, it, expect } from 'vitest';
import {
  buyUpgrade,
  calculateEffectiveCPS,
  checkAchievements,
  checkThursdayUnlock,
  checkCpsMilestones,
  completeThursday,
  createInitialState,
  describeFridayLevel,
  deserializeState,
  formatFridayLevel,
  donate,
  emergencyCoffee,
  endFriday,
  enterDungeon,
  enterRoguelikeMode,
  exitDungeon,
  fightBoss,
  fightMonster,
  formatRealMinutes,
  getFridayLevelDisplay,
  getActProgress,
  getActRange,
  getCpsMultiplier,
  getCurrentAct,
  getLatestDialogueIndex,
  getPendingBoss,
  InvalidSaveError,
  MAX_SAFE_GAME_VALUE,
  getPlayerDamage,
  getPlayerMaxHealth,
  getRequiredFridayPoints,
  getThursdayClock,
  getThursdayLockedMessage,
  getThursdayReport,
  getUpgradeCost,
  isBossAvailable,
  isBossDefeated,
  isDungeonUnlocked,
  isFridayActive,
  isThursdayActive,
  isUpgradeLockedByAct,
  movePlayer,
  processRoguelikeEvent,
  retireRoguelikeRun,
  renderMap,
  resetThursday,
  sendMail,
  serializeState,
  applyOfflineProgress,
  applySuspendedCredit,
  tickThursday,
  toggleThursday,
  triggerThursdayEvent,
  useBlessing,
  validateGameValues,
  work,
  type GameState
} from './game-engine';
import * as content from './content';
import {
  ACHIEVEMENTS,
  BLESSING_COST_FO,
  BOSS_COUNTER_BASE,
  BOSS_COUNTER_PER_ACT,
  BOSS_DAMAGE_FACTOR,
  BOSS_DAMAGE_MIN,
  DIALOGUES,
  bossDisplayName,
  DONATE_DURATION_MS,
  EMERGENCY_BASE_COFFEE,
  EMERGENCY_COOLDOWN_MS,
  EMERGENCY_COST_FO,
  EMERGENCY_CPS_WINDOW_S,
  EMERGENCY_MAX_THRESHOLD_RATIO,
  FO_MAX,
  FO_PER_CURSE,
  FO_PER_FRIDAY,
  FO_PER_THURSDAY,
  INITIAL_BOSSES,
  INITIAL_FAVOR_OFICINA,
  MONSTER_COUNTER_BASE,
  MONSTER_COUNTER_PER_ACT,
  MONSTER_DAMAGE_FACTOR,
  MONSTER_DAMAGE_MIN,
  PLAYER_BASE_HEALTH,
  PLAYER_HEALTH_PER_STAT,
  POST_GAME_COMPLETION_FRIDAY_LEVEL,
  ROGUE_BONUS_CAP,
  ROGUE_DEFEAT_COOLDOWN_MS,
  ROGUE_EVENT_DEFS,
  ROGUE_EVENTS,
  ROGUE_HIGH_SCORE,
  ROGUE_RETIRE_COOLDOWN_MS,
  ROGUE_START_RESERVE,
  ROGUELIKE_UNLOCK_FRIDAY_LEVEL,
  SAVE_VERSION,
  THURSDAY_END,
  THURSDAY_EVENT_CHECK_INTERVAL,
  THURSDAY_EVENTS,
  THURSDAY_HOUR_POINTS,
  THURSDAY_START,
  THURSDAY_TICK_SECONDS,
  THURSDAY_UPGRADE_POINTS,
  THURSDAY_UPGRADE_POINTS_CAP
} from './content';

describe('Progresión (Fase 1)', () => {
  it('el acto depende de los bosses derrotados', () => {
    const state = createInitialState();
    expect(getCurrentAct(state)).toBe(1);
    state.defeatedBosses = ['Damián Rebelde'];
    expect(getCurrentAct(state)).toBe(2);
    state.defeatedBosses = INITIAL_BOSSES.map(b => b.name);
    expect(getCurrentAct(state)).toBe(6);
  });

  it('el progreso del acto se calcula sobre el spawnAt del jefe', () => {
    const state = createInitialState();
    state.totalCoffee = 1500;
    expect(getActProgress(state)).toBeCloseTo(0.5, 5);
  });

  it('los diálogos del Acto 6 son alcanzables', () => {
    const state = createInitialState();
    state.defeatedBosses = INITIAL_BOSSES.map(b => b.name);
    state.totalCoffee = 100000;
    expect(getLatestDialogueIndex(state)).toBe(DIALOGUES.length - 1);
  });

  it('la dungeon se desbloquea en el acto de su boss', () => {
    const state = createInitialState();
    expect(isDungeonUnlocked(state, 'cafeteriaOscura')).toBe(false);
    state.defeatedBosses = ['Damián Rebelde'];
    expect(isDungeonUnlocked(state, 'cafeteriaOscura')).toBe(true);
  });

  it('el boss sólo está disponible en su acto y con café suficiente', () => {
    const state = createInitialState();
    const boss = state.bosses.find(b => b.act === 2)!;
    expect(isBossAvailable(state, boss)).toBe(false);
    state.defeatedBosses = ['Damián Rebelde'];
    state.totalCoffee = boss.spawnAt - 1;
    expect(isBossAvailable(state, boss)).toBe(false);
    state.totalCoffee = boss.spawnAt;
    expect(isBossAvailable(state, boss)).toBe(true);
  });

  it('bloquea compras al superar el rango del acto sin boss pendiente', () => {
    const state = createInitialState();
    state.defeatedBosses = ['Damián Rebelde'];
    state.totalCoffee = 9999; // acto 2 (4000-8500) ya superado, boss derrotado
    state.coffee = 1e9;
    const result = buyUpgrade(state, 'upgrade6'); // sólo CPS: no ayuda en combate
    expect(result.ok).toBe(false);
  });

  it('el costo del upgrade se preserva entre serialización y carga', () => {
    const state = createInitialState();
    state.coffee = 1000;
    state.totalCoffee = 1000;
    buyUpgrade(state, 'upgrade1');
    const before = getUpgradeCost(state.upgrades.upgrade1);
    const restored = deserializeState(serializeState(state));
    expect(getUpgradeCost(restored.upgrades.upgrade1)).toBeCloseTo(before, 10);
  });

  it('cada boss es vencible con estadísticas razonables del acto', () => {
    for (const boss of INITIAL_BOSSES) {
      const charisma = boss.act * 10;
      const strength = boss.act * 20;
      const damage = Math.max(1, Math.floor((charisma + strength) * 0.5));
      const hits = Math.ceil(boss.maxHealth / damage);
      expect(hits).toBeLessThanOrEqual(40);
    }
  });
});

describe('Spawns y guion (design §5.1)', () => {
  it('los jefes aparecen en los umbrales esperados', () => {
    expect(INITIAL_BOSSES.map(boss => boss.spawnAt)).toEqual([3000, 8100, 17100, 27100, 42000, 60000]);
  });

  it('cada acto anuncia a su jefe en el umbral de spawn con displayName y alias', () => {
    const expected = [
      { title: 'Boss del Acto 1: Damián Rebelde', threshold: 3000, place: 'Sala de Reuniones', alias: 'sala de reuniones' },
      { title: 'Boss del Acto 2: Crisis de Arganaraz', threshold: 8100, place: 'Cafetería Oscura', alias: 'cafetería oscura' },
      { title: 'Boss del Acto 3: Esbirro de Lucía', threshold: 17100, place: 'Casa de Damián', alias: 'casa de damián' },
      { title: 'Boss del Acto 4: Sonrisa Inquebrantable', threshold: 27100, place: 'Bodega Secreta', alias: 'bodega secreta' },
      { title: 'Boss del Acto 5: Niebla Azul', threshold: 42000, place: 'Posada de los Perros', alias: 'posada de los perros' },
      { title: 'Boss del Acto 6: Lucía Final', threshold: 60000, place: 'Oficina Central', alias: 'oficina central' }
    ];
    for (const item of expected) {
      const dialogue = DIALOGUES.find(entry => entry.title === item.title);
      expect(dialogue?.threshold).toBe(item.threshold);
      expect(dialogue?.message).toBe(
        `El jefe de este acto te espera: ${item.place}. Escribí: explorar ${item.alias}`
      );
    }
    // El umbral de cada anuncio es el spawnAt del jefe de ese acto.
    expect(expected.map(item => item.threshold)).toEqual(INITIAL_BOSSES.map(boss => boss.spawnAt));
  });

  it('Fondos para la Victoria (41.900) se ordena antes del aviso de la Niebla (42.000)', () => {
    const funds = DIALOGUES.find(entry => entry.title === 'Fondos para la Victoria');
    const fog = DIALOGUES.find(entry => entry.title === 'Boss del Acto 5: Niebla Azul');
    expect(funds?.threshold).toBe(41900);
    expect(fog?.threshold).toBe(42000);
    expect(DIALOGUES.indexOf(funds!)).toBeLessThan(DIALOGUES.indexOf(fog!));
  });

  it('renombra el diálogo de 8.500 y la presentación de la Niebla en 90.000', () => {
    const smile = DIALOGUES.find(entry => entry.threshold === 8500);
    expect(smile?.title).toBe('La Sonrisa se Instala');
    expect(smile?.message).toContain('sonrisa inquebrantable se ha instalado');

    const fog = DIALOGUES.find(entry => entry.threshold === 90000);
    expect(fog?.title).toBe('La Niebla Azul Volvió');
    expect(fog?.message).toBe(
      'La niebla azul volvió a posarse sobre los posos. Esta vez no parece un jefe… parece una invitación.'
    );
  });

  it('el epílogo del acto 6 espera a los 6 jefes y el anuncio de Lucía no se gatea', () => {
    const epilogue = DIALOGUES.filter(entry => entry.threshold >= 55000 && entry.narrator !== 'Sistema');
    expect(epilogue.length).toBeGreaterThan(0);
    expect(epilogue.every(entry => entry.requiresBosses === 6)).toBe(true);

    const withoutLucia = createInitialState();
    withoutLucia.totalCoffee = 100000;
    withoutLucia.defeatedBosses = INITIAL_BOSSES.slice(0, 5).map(boss => boss.name);
    expect(DIALOGUES[getLatestDialogueIndex(withoutLucia)].title).toBe('Boss del Acto 6: Lucía Final');

    const complete = createInitialState();
    complete.totalCoffee = 100000;
    complete.defeatedBosses = INITIAL_BOSSES.map(boss => boss.name);
    expect(getLatestDialogueIndex(complete)).toBe(DIALOGUES.length - 1);
  });
});

describe('Feliz Jueves (Fase 2)', () => {
  function activeThursday(): GameState {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = THURSDAY_START;
    return state;
  }

  function eventPoints(name: string): number {
    const template = THURSDAY_EVENTS.find(event => event.name === name);
    if (!template) throw new Error(`Evento desconocido: ${name}`);
    return template.points;
  }

  function seedEvent(state: GameState, name: string, duration?: number): void {
    const template = THURSDAY_EVENTS.find(event => event.name === name);
    if (!template) throw new Error(`Evento desconocido: ${name}`);
    state.activeThursdayEvents.push({
      name: template.name,
      type: template.type,
      duration: duration ?? template.duration,
      factor: template.factor,
      cooldownFactor: template.cooldownFactor,
      points: template.points
    });
  }

  // Cierra el jueves desde las 23:59: un solo tick acredita las 15 horas de supervivencia.
  function closeThursday(state: GameState, random: () => number = () => 1): string[] {
    state.thursdayTime = THURSDAY_END - THURSDAY_TICK_SECONDS;
    return tickThursday(state, random);
  }

  it('un tick avanza el reloj 30 segundos de juego y cuenta un tick real', () => {
    const state = activeThursday();
    tickThursday(state, () => 1);
    expect(state.thursdayTime).toBe(THURSDAY_START + THURSDAY_TICK_SECONDS);
    expect(state.thursdayStats.totalThursdayTime).toBe(1);
  });

  it('1.800 ticks completan el jueves (23:59 en el tick 1.799)', () => {
    const state = activeThursday();
    expect(THURSDAY_TICK_SECONDS).toBe(30);

    let ticks = 0;
    while (state.thursdayStats.thursdaysSurvived === 0 && ticks <= 5000) {
      if (ticks === 1799) {
        // Justo antes del cierre: 23:59, a un tick de las 24:00.
        expect(getThursdayClock(state)).toBe('23:59');
      }
      tickThursday(state, () => 1);
      ticks += 1;
    }

    expect(ticks).toBe(1800);
    expect(state.thursdayStats.thursdaysSurvived).toBe(1);
    expect(state.thursdayStats.totalThursdayTime).toBe(1800);
    // 09:00→24:00 = 54.000 s de juego, y 1800 ticks × 1 s real = 1800 s = 30 min.
    expect(THURSDAY_START + ticks * THURSDAY_TICK_SECONDS).toBe(THURSDAY_END);
    expect(ticks / 60).toBe(30);
    // Sin eventos ni compras solo queda el piso de supervivencia: 15 h × 250 = 3.750.
    expect(state.fridayUnlocked).toBe(true);
    expect(state.fridayLevel).toBe(1);
    // §2.1: el reloj queda pausado en el cierre; el reset a las 09:00 lo hace endFriday.
    expect(state.thursdayTime).toBe(THURSDAY_END);
  });

  it('el reloj se pausa durante el Buen Finde', () => {
    const state = activeThursday();
    state.thursdayTime = 40000;
    state.fridayUnlocked = true;
    seedEvent(state, 'Hora Feliz');
    const messages = tickThursday(state, () => 1);
    expect(messages).toEqual([]);
    expect(state.thursdayTime).toBe(40000);
    expect(state.activeThursdayEvents[0].duration).toBe(120);
  });

  it('los eventos descuentan un tick real por tick, no 30', () => {
    const state = activeThursday();
    seedEvent(state, 'Reunión Improvisada');
    tickThursday(state, () => 1);
    expect(state.activeThursdayEvents[0].duration).toBe(239);
  });

  it('una maldición de 240 s dura 240 ticks y expira dentro del jueves', () => {
    const state = activeThursday();
    triggerThursdayEvent(state, () => 0); // Reunión Improvisada: duration 240
    expect(state.activeThursdayEvents[0].duration).toBe(240);

    let ticks = 0;
    while (state.activeThursdayEvents.length > 0 && ticks <= 1800) {
      tickThursday(state, () => 1); // nunca dispara eventos nuevos
      ticks += 1;
    }

    expect(ticks).toBe(240);
    expect(ticks).toBeLessThan(1800);
    expect(state.thursdayStats.thursdaysSurvived).toBe(0);
  });

  it('la duración baja 1 por tick, no 30', () => {
    const state = activeThursday();
    triggerThursdayEvent(state, () => 0); // duration 240
    for (let i = 0; i < 10; i++) tickThursday(state, () => 1);
    expect(state.activeThursdayEvents[0].duration).toBe(230);
  });

  it('un jueves completo hace exactamente 30 chequeos de evento (1 cada 60 ticks)', () => {
    const state = activeThursday();
    let checks = 0;
    const neverTriggers = () => {
      checks += 1;
      return 1; // 1 ≥ 0,55: pasa el chequeo sin sortear evento
    };

    for (let tick = 0; tick < 1800; tick++) tickThursday(state, neverTriggers);

    expect(checks).toBe(30);
    expect(1800 / THURSDAY_EVENT_CHECK_INTERVAL).toBe(30);
    expect(Object.values(state.thursdayStats.eventsEncountered).reduce((total, count) => total + count, 0)).toBe(0);
  });

  it('no re-desbloquea el viernes dentro del mismo ciclo', () => {
    const state = activeThursday();
    state.thursdayTime = THURSDAY_END - THURSDAY_TICK_SECONDS;
    state.buenFindePoints = getRequiredFridayPoints(state) + 100;
    tickThursday(state, () => 1);
    expect(state.fridayLevel).toBe(1);
    // §2.1: el reloj queda pausado en el cierre; el reset a las 09:00 lo hace endFriday.
    expect(state.thursdayTime).toBe(THURSDAY_END);
    tickThursday(state, () => 1);
    tickThursday(state, () => 1);
    expect(state.fridayLevel).toBe(1);
  });

  it('los eventos del jueves se re-aplican al cargar', () => {
    const state = activeThursday();
    // Shape v3: sin `points`, se recupera de la tabla de §2.4 al normalizar.
    state.activeThursdayEvents = [{ name: 'Café Agotado', type: 'curse', duration: 100, factor: 0.3, points: 150 }];
    expect(getCpsMultiplier(state)).toBeCloseTo(0.3, 5);
    const restored = deserializeState(serializeState(state));
    expect(getCpsMultiplier(restored)).toBeCloseTo(0.3, 5);
    expect(restored.activeThursdayEvents[0].points).toBe(150);
  });

  it('el mail del jefe duplica el cooldown de mail', () => {
    const state = activeThursday();
    state.activeThursdayEvents = [{ name: 'Mail del Jefe', type: 'curse', duration: 100, cooldownFactor: 2, points: 90 }];
    const restored = deserializeState(serializeState(state));
    expect(restored.activeThursdayEvents[0].cooldownFactor).toBe(2);
  });

  it('§2.6 test 4: la maldición no se duplica y paga al expirar, no al empezar', () => {
    const state = activeThursday();
    const started = triggerThursdayEvent(state, () => 0.1);
    expect(started).toEqual(['⚠️ Reunión Improvisada: -50% CPS por 4 min.']);
    expect(state.buenFindePoints).toBe(0);
    expect(state.favorOficina).toBe(0);
    expect(state.activeThursdayEvents).toHaveLength(1);

    // Segundo sorteo del mismo tipo: se descarta el chequeo, no se reemplaza por otro.
    expect(triggerThursdayEvent(state, () => 0.1)).toEqual([]);
    expect(state.activeThursdayEvents).toHaveLength(1);

    for (let tick = 0; tick < 240; tick++) tickThursday(state, () => 1);
    expect(state.activeThursdayEvents).toHaveLength(0);
    // 120 de la maldición + 2 horas de reloj × 250 (240 ticks × 30 s = 7.200 s de juego).
    expect(state.buenFindePoints).toBe(eventPoints('Reunión Improvisada') + 2 * THURSDAY_HOUR_POINTS);
    expect(state.favorOficina).toBe(FO_PER_CURSE);
  });

  it('§2.6 test 5: duraciones 240/180/120/120/180 y chequeo cada 60 ticks', () => {
    expect(THURSDAY_EVENTS.map(event => event.duration)).toEqual([240, 180, 120, 120, 180]);
    expect(THURSDAY_EVENT_CHECK_INTERVAL).toBe(60);
    // 30 chequeos por jueves: 1.800 ticks / 60 = 30.
    expect(1800 / THURSDAY_EVENT_CHECK_INTERVAL).toBe(30);
  });

  it('§2.6 test 2: 12 maldiciones (5/4/3) y 10 compras cierran en 5.460', () => {
    const reunion = eventPoints('Reunión Improvisada');
    const mail = eventPoints('Mail del Jefe');
    const agotado = eventPoints('Café Agotado');
    // Reparto representativo de Design: 5 Reunión + 4 Mail + 3 Café Agotado.
    const events = 5 * reunion + 4 * mail + 3 * agotado;
    expect(events).toBe(1410);
    // El cuadro de §2.6 es una ESPERANZA (12,375 maldiciones × 118 = 1.460 → 5.510; con 12
    // exactas el promedio daría 5.466). Como los puntos siempre son múltiplos de 30, ningún
    // reparto entero de 12 maldiciones alcanza 1.416: el total entero representativo es 5.460.
    expect(12 * 118 + 15 * THURSDAY_HOUR_POINTS + THURSDAY_UPGRADE_POINTS_CAP * THURSDAY_UPGRADE_POINTS).toBe(5466);
    expect(events + 15 * THURSDAY_HOUR_POINTS + THURSDAY_UPGRADE_POINTS_CAP * THURSDAY_UPGRADE_POINTS).toBe(5460);

    const state = activeThursday();
    state.coffee = 1e9;
    for (let purchase = 0; purchase < 12; purchase++) buyUpgrade(state, 'upgrade1');
    expect(state.thursdayUpgradesScored).toBe(THURSDAY_UPGRADE_POINTS_CAP);
    expect(state.buenFindePoints).toBe(THURSDAY_UPGRADE_POINTS_CAP * THURSDAY_UPGRADE_POINTS);

    // Cada tick de la oleada expira sus eventos (duration 1): máx. 1 activo por tipo.
    const waves = [
      ['Reunión Improvisada', 'Mail del Jefe', 'Café Agotado'],
      ['Reunión Improvisada', 'Mail del Jefe', 'Café Agotado'],
      ['Reunión Improvisada', 'Mail del Jefe', 'Café Agotado'],
      ['Reunión Improvisada', 'Mail del Jefe'],
      ['Reunión Improvisada']
    ];
    for (const wave of waves) {
      for (const name of wave) seedEvent(state, name, 1);
      tickThursday(state, () => 1);
    }
    expect(state.buenFindePoints).toBe(THURSDAY_UPGRADE_POINTS_CAP * THURSDAY_UPGRADE_POINTS + 1410);

    const closing = closeThursday(state);
    expect(closing.join('\n')).toContain('Cerraste el jueves con 5460 puntos (umbral 1000). Nivel 1 de Finde (1 Jueves exitoso).');
    expect(state.fridayLevel).toBe(1);
    expect(state.buenFindePoints).toBe(0);

    // Un nivel por jueves; el umbral depende solo de fridayLevel y la puntuación vuelve a 0.
    for (let level = 1; level < POST_GAME_COMPLETION_FRIDAY_LEVEL; level++) {
      endFriday(state);
      state.buenFindePoints = getRequiredFridayPoints(state);
      closeThursday(state);
      expect(state.fridayLevel).toBe(level + 1);
      expect(state.buenFindePoints).toBe(0);
    }
    expect(state.fridayLevel).toBe(POST_GAME_COMPLETION_FRIDAY_LEVEL);
    expect(state.postGameCompleted).toBe(true);
  });

  it('§2.6: la fórmula 3.750 + 300 + 30·(4a+3b+5c) siempre da múltiplo de 30', () => {
    const base = 15 * THURSDAY_HOUR_POINTS + THURSDAY_UPGRADE_POINTS_CAP * THURSDAY_UPGRADE_POINTS;
    expect(base).toBe(4050); // 3.750 + 300, ya múltiplo de 30

    const distributions: Array<[number, number, number]> = [
      [5, 4, 3],
      [1, 6, 5],
      [3, 4, 5],
      [12, 0, 0],
      [0, 0, 12]
    ];
    for (const [a, b, c] of distributions) {
      expect(a + b + c).toBe(12);
      const events =
        a * eventPoints('Reunión Improvisada') +
        b * eventPoints('Mail del Jefe') +
        c * eventPoints('Café Agotado');
      // Cada maldición paga 120/90/150 = 30 × (4 / 3 / 5).
      expect(events).toBe(30 * (4 * a + 3 * b + 5 * c));
      const total = base + events;
      expect(total).toBe(base + 30 * (4 * a + 3 * b + 5 * c));
      expect(total % 30).toBe(0);
    }

    expect(base + 30 * (4 * 5 + 3 * 4 + 5 * 3)).toBe(5460);
    // Ningún reparto entero llega a 5.466 ni a 5.510: son promedios de Design, no alcanzables.
    expect((5466 - base) % 30).not.toBe(0);
    expect((5510 - base) % 30).not.toBe(0);
  });

  it('§2.6 caso conservador: 3 Reunión + 4 Mail + 3 Café deja 4.920 y supera el umbral 4.200', () => {
    const events =
      3 * eventPoints('Reunión Improvisada') +
      4 * eventPoints('Mail del Jefe') +
      3 * eventPoints('Café Agotado');
    expect(events).toBe(1170);
    const total = 15 * THURSDAY_HOUR_POINTS + events;
    expect(total).toBe(4920);
    expect(total).toBeGreaterThan(4200);
  });

  it('§2.6 test 3: sin eventos ni compras el piso es 3.750 y el nivel 5 falla una sola vez', () => {
    const state = activeThursday();
    state.fridayLevel = 4; // nivel 5 de Finde: umbral 4.200
    const failed = closeThursday(state);
    expect(failed.join('\n')).toContain('Juntaste 3750 de 4200 puntos');
    expect(failed.join('\n')).toContain('Te quedan 1125 puntos de arrastre');
    expect(state.buenFindePoints).toBe(1125);
    expect(state.thursdayTime).toBe(THURSDAY_START);
    expect(state.fridayLevel).toBe(4);
    expect(state.activeThursdayEvents).toEqual([]);
    expect(state.thursdayHoursScored).toBe(0);

    const passed = closeThursday(state);
    expect(passed.join('\n')).toContain('Cerraste el jueves con 4875 puntos (umbral 4200)');
    expect(state.fridayLevel).toBe(5);
    expect(state.buenFindePoints).toBe(0);
  });

  it('POS-2: nivel 3 desbloquea el roguelike y nivel 5 cierra el post-game', () => {
    const state = activeThursday();
    state.fridayLevel = 2;
    state.buenFindePoints = getRequiredFridayPoints(state);
    const level3 = closeThursday(state).join('\n');
    expect(state.fridayLevel).toBe(3);
    expect(level3).toContain('🎮 ¡ROGUELIKE DESBLOQUEADO! Escribí "rogue" para arrancar una partida de 5 eventos.');
    expect(state.postGameCompleted).toBe(false);

    state.fridayUnlocked = false;
    state.fridayLevel = 4;
    state.buenFindePoints = getRequiredFridayPoints(state);
    const level5 = closeThursday(state).join('\n');
    expect(state.fridayLevel).toBe(5);
    expect(state.postGameCompleted).toBe(true);
    expect(level5).toContain(
      '🏆 ¡FELIZ JUEVES COMPLETADO! Nivel máximo (5) · Finde de exhibición.'
    );
    expect(level5).not.toContain('¡HAS COMPLETADO EL POST-GAME!');
  });

  it('POS-3: arranque con 20 FO y Mail del Jefe inicial al empezar cada Jueves', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    const start = toggleThursday(state);
    const intro = start.messages.join('\n');
    expect(state.favorOficina).toBe(INITIAL_FAVOR_OFICINA);
    expect(intro).toContain('Arrancás con 20 de Favor de Oficina y el primer mail del jefe ya está en tu bandeja.');
    expect(intro).toContain('📧 Mail del Jefe: cooldown de correo ×2 por 3 min.');
    expect(state.activeThursdayEvents.map(event => event.name)).toEqual(['Mail del Jefe']);

    // Segundo toggle: el jueves ya está activo, no re-inicia ni vuelve a otorgar FO.
    expect(toggleThursday(state).messages).toEqual([]);
    expect(state.favorOficina).toBe(INITIAL_FAVOR_OFICINA);

    // Tras el Finde, el nuevo Jueves vuelve a traer el Mail del Jefe y conserva el FO.
    state.favorOficina = 60;
    const reset = resetThursday(state).join('\n');
    expect(reset).toContain('📧 Mail del Jefe');
    expect(state.activeThursdayEvents.map(event => event.name)).toEqual(['Mail del Jefe']);
    expect(state.favorOficina).toBe(60);
  });

  it('no desbloquea el Jueves con 5 jefes aunque el café llegue al fin del Acto 6', () => {
    const state = createInitialState();
    state.defeatedBosses = INITIAL_BOSSES.slice(0, 5).map(boss => boss.name);
    state.totalCoffee = content.ACTS[content.ACTS.length - 1].end;
    expect(checkThursdayUnlock(state)).toEqual([]);
    expect(state.thursdayModeUnlocked).toBe(false);
    expect(getThursdayLockedMessage(state)).toEqual([
      '⏰ El Feliz Jueves se abre al derrotar a los 6 jefes y llegar a 100.000 de café total.',
      'Te faltan 1 jefes y 0 café.'
    ]);
  });

  it('§2.6 test 6: FO 190 con arranque 20 + inicial, bendición única y emergencia con 300 s', () => {
    // POS-3/POS-4: primer jueves real (toggle) → 20 FO y el Mail del Jefe inicial ya activo.
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    toggleThursday(state);
    expect(state.favorOficina).toBe(INITIAL_FAVOR_OFICINA);
    expect(state.activeThursdayEvents.map(event => event.name)).toEqual(['Mail del Jefe']);

    // 12 maldiciones aleatorias (Café Agotado) que expiran al tick siguiente.
    for (let curse = 0; curse < 12; curse++) {
      seedEvent(state, 'Café Agotado', 1);
      tickThursday(state, () => 1);
    }
    // Dejá expirar el Mail del Jefe inicial (180 ticks): suman sus +10 FO.
    for (let tick = 0; state.activeThursdayEvents.length > 0 && tick < 180; tick++) {
      tickThursday(state, () => 1);
    }
    expect(state.favorOficina).toBe(INITIAL_FAVOR_OFICINA + 12 * FO_PER_CURSE + FO_PER_CURSE);

    state.buenFindePoints = 4200;
    closeThursday(state);
    // 20 de arranque + 130 de las 13 maldiciones + 15 del cierre + 25 del Finde = 190 < 200.
    expect(state.favorOficina).toBe(
      INITIAL_FAVOR_OFICINA + 13 * FO_PER_CURSE + FO_PER_THURSDAY + FO_PER_FRIDAY
    );
    expect(state.favorOficina).toBe(190);
    expect(state.favorOficina).toBeLessThan(FO_MAX);

    state.fridayUnlocked = false;
    state.thursdayTime = THURSDAY_START;
    expect(useBlessing(state).ok).toBe(true);
    expect(state.favorOficina).toBe(190 - BLESSING_COST_FO);
    const secondBlessing = useBlessing(state);
    expect(secondBlessing.ok).toBe(false);
    expect(secondBlessing.messages).toEqual(['🙏 Ya hay una bendición activa. Esperá a que termine.']);
    expect(state.favorOficina).toBe(190 - BLESSING_COST_FO);

    state.favorOficina = FO_MAX;
    const now = 5000000;
    expect(emergencyCoffee(state, now).ok).toBe(true);
    expect(state.emergencyCooldownUntil).toBe(now + EMERGENCY_COOLDOWN_MS);
    const cooling = emergencyCoffee(state, now + 60000);
    expect(cooling.ok).toBe(false);
    expect(cooling.messages).toEqual(['⏳ El café de emergencia está en enfriamiento: 04:00.']);
    expect(emergencyCoffee(state, now + EMERGENCY_COOLDOWN_MS).ok).toBe(true);
  });

  it('el Favor de Oficina no pasa del tope 200 (aplicado después de los bonus de cierre)', () => {
    const state = activeThursday();
    state.favorOficina = 195;
    seedEvent(state, 'Café Agotado', 1);
    tickThursday(state, () => 1);
    expect(state.favorOficina).toBe(FO_MAX); // 195 + 10 = 205 → 200
  });

  it('§2.5: el tope de 200 se aplica en cada suma de FO', () => {
    const state = activeThursday();
    state.favorOficina = 190;
    state.buenFindePoints = 4200;
    closeThursday(state);
    expect(state.favorOficina).toBe(FO_MAX);
    expect(190 + FO_PER_THURSDAY + FO_PER_FRIDAY - FO_MAX).toBe(30);
  });

  it('§2.3: al terminar el Finde se vuelve a las 09:00 con 0 puntos y el nivel se conserva', () => {
    const state = activeThursday();
    state.fridayUnlocked = true;
    state.fridayLevel = 2;
    state.buenFindePoints = 120; // no se retiene el 30% al cerrar el Finde
    const messages = endFriday(state);
    expect(state.buenFindePoints).toBe(0);
    expect(state.thursdayTime).toBe(THURSDAY_START);
    expect(state.fridayLevel).toBe(2);
    expect(messages.join('\n')).toContain('El nivel 2 se conserva.');
  });

  it('el café de emergencia no suma a totalCoffee', () => {
    const state = activeThursday();
    state.favorOficina = EMERGENCY_COST_FO;
    state.cps = 5;
    expect(emergencyCoffee(state, 1000).ok).toBe(true);
    const cap = Math.floor(INITIAL_BOSSES[0].spawnAt * EMERGENCY_MAX_THRESHOLD_RATIO);
    expect(state.coffee).toBe(cap);
    expect(state.totalCoffee).toBe(0);
    expect(state.favorOficina).toBe(0);
  });

  it('O19: a CPS bajo la emergencia entrega la base y no toca totalCoffee', () => {
    const state = activeThursday();
    state.favorOficina = EMERGENCY_COST_FO;
    state.cps = 1;
    const result = emergencyCoffee(state, 1000);
    const base = EMERGENCY_BASE_COFFEE + 1 * EMERGENCY_CPS_WINDOW_S;
    expect(result.messages.join(' ')).toContain(`+${base} café`);
    expect(result.messages.join(' ')).not.toContain('tope de rescate');
    expect(state.coffee).toBe(base);
    expect(state.totalCoffee).toBe(0);
  });

  it('O19: cerca del jefe no da migajas; conserva la fracción del umbral', () => {
    const state = activeThursday();
    state.favorOficina = EMERGENCY_COST_FO;
    state.totalCoffee = INITIAL_BOSSES[0].spawnAt - 1; // a un café del jefe
    state.cps = 1000;                                   // la base daría 60.100
    const cap = Math.floor(INITIAL_BOSSES[0].spawnAt * EMERGENCY_MAX_THRESHOLD_RATIO);
    const result = emergencyCoffee(state, 1000);
    expect(state.coffee).toBe(cap);
    expect(state.coffee).toBeGreaterThanOrEqual(50); // sigue sirviendo de rescate
    expect(state.totalCoffee).toBe(INITIAL_BOSSES[0].spawnAt - 1);
    expect(result.messages.join(' ')).toContain(`+${cap} café (tope de rescate)`);
  });

  it('O19: con el jefe todavía lejos el tope es la fracción del umbral', () => {
    const state = activeThursday();
    state.favorOficina = EMERGENCY_COST_FO;
    state.totalCoffee = 0;
    state.cps = 1000; // base 60.100, muy por encima del tope
    const cap = Math.floor(INITIAL_BOSSES[0].spawnAt * EMERGENCY_MAX_THRESHOLD_RATIO);
    expect(emergencyCoffee(state, 1000).ok).toBe(true);
    expect(state.coffee).toBe(cap);
    expect(state.totalCoffee).toBe(0);
  });

  it('O19: si el jefe ya está disponible el tope es una fracción del umbral', () => {
    const state = activeThursday();
    state.favorOficina = EMERGENCY_COST_FO;
    state.totalCoffee = INITIAL_BOSSES[0].spawnAt; // Damián ya disponible
    state.cps = 1000;
    const cap = Math.floor(INITIAL_BOSSES[0].spawnAt * EMERGENCY_MAX_THRESHOLD_RATIO);
    expect(emergencyCoffee(state, 1000).ok).toBe(true);
    expect(state.coffee).toBe(cap);
  });

  it('O19: en post-game el tope usa el cierre del acto y evita saltos enormes', () => {
    const state = activeThursday();
    state.defeatedBosses = INITIAL_BOSSES.map(boss => boss.name);
    state.totalCoffee = 100000;
    state.favorOficina = EMERGENCY_COST_FO;
    state.cps = 1_000_000;
    const cap = Math.floor(getActRange(6).end * EMERGENCY_MAX_THRESHOLD_RATIO);
    expect(emergencyCoffee(state, 1000).ok).toBe(true);
    expect(state.coffee).toBe(cap);
  });

  it('bendición y emergencia exigen jueves activo y FO suficiente', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true; // desbloqueado, pero el reloj sigue en 0
    state.favorOficina = FO_MAX;
    expect(useBlessing(state).ok).toBe(false);
    expect(emergencyCoffee(state).ok).toBe(false);

    state.thursdayTime = THURSDAY_START;
    state.favorOficina = 0;
    expect(useBlessing(state).messages.join(' ')).toContain('Necesitás 30 de Favor de Oficina (tenés 0)');
    expect(emergencyCoffee(state).messages.join(' ')).toContain('Necesitás 20 de Favor de Oficina (tenés 0)');
  });

  it('durante el Finde no se puede usar FO ni sumar puntos o cupo del jueves', () => {
    const state = activeThursday();
    state.fridayUnlocked = true;
    state.fridayEndTime = 600000;
    state.favorOficina = FO_MAX;
    state.coffee = 1000;
    state.totalCoffee = 0;

    expect(isThursdayActive(state)).toBe(false);
    expect(useBlessing(state).ok).toBe(false);
    expect(emergencyCoffee(state).ok).toBe(false);
    expect(state.activeThursdayEvents).toHaveLength(0);
    expect(state.favorOficina).toBe(FO_MAX);

    const result = buyUpgrade(state, 'upgrade1');
    expect(result.ok).toBe(true);
    expect(state.buenFindePoints).toBe(0);
    expect(state.thursdayUpgradesScored).toBe(0);
  });

  it('derrotar jefes durante el jueves no otorga puntos de Buen Finde', () => {
    const state = activeThursday();
    state.charisma = 5000;
    state.coffeeStrength = 5000;
    state.inDungeon = true;
    state.currentBoss = { ...state.bosses[0], health: 1 };
    let now = 100000;
    while (state.currentBoss) {
      fightBoss(state, now);
      now += 3000;
    }
    expect(state.defeatedBosses).toContain('Damián Rebelde');
    expect(state.buenFindePoints).toBe(0);
  });

  it('no queda ninguna tabla de puntos por acción (THURSDAY_POINTS se eliminó)', () => {
    expect('THURSDAY_POINTS' in content).toBe(false);
  });

  it('completeThursday desbloquea viernes sólo una vez', () => {
    const state = activeThursday();
    state.buenFindePoints = getRequiredFridayPoints(state) + 1;
    const messages = completeThursday(state);
    expect(messages.join(' ')).toContain('BUEN FINDE');
    expect(state.fridayLevel).toBe(1);
    // Acá se llama completeThursday directo, sin avanzar el reloj: queda en 09:00.
    expect(state.thursdayTime).toBe(THURSDAY_START);
  });
});

describe('Panel del jueves', () => {
  it('reporta reloj, tiempo restante, puntos, FO y próximo hito', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.buenFindePoints = 250;
    state.favorOficina = 45;
    const report = getThursdayReport(state, 0);
    expect(report[0]).toBe('⏰ FELIZ JUEVES — 09:00 (faltan 15h 00m · ~30 min reales)');
    expect(report[1]).toBe('Buen Finde: 250/1000 puntos | Nivel 0 de Finde (0 Jueves exitosos)');
    expect(report[2]).toBe(
      `Favor de Oficina: 45/200 — se gana +${FO_PER_CURSE} por maldición superada, +${FO_PER_THURSDAY} al cerrar el jueves y +${FO_PER_FRIDAY} extra si llegás al Finde.`
    );
    expect(report).toContain('Eventos activos:');
    expect(report).toContain('Ninguno. Aprovechá para producir.');
    expect(report[report.length - 1]).toBe('Próximo hito: nivel 1 (1 Jueves exitoso) con 1000 puntos.');
  });

  it('muestra los eventos activos con su duración restante', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.activeThursdayEvents = [
      { name: 'Reunión Improvisada', type: 'curse', duration: 240, factor: 0.5, points: 120 },
      { name: 'Mail del Jefe', type: 'curse', duration: 180, cooldownFactor: 2, points: 90 }
    ];
    const report = getThursdayReport(state, 0).join('\n');
    expect(report).toContain(
      `• Reunión Improvisada (×0,5 CPS) — quedan 4 min 0 s · al terminar: +120 pts +${FO_PER_CURSE} FO`
    );
    expect(report).toContain(
      `• Mail del Jefe (×2 cooldown de correo) — quedan 3 min 0 s · al terminar: +90 pts +${FO_PER_CURSE} FO`
    );
  });

  it('las bendiciones no prometen premio al terminar', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.activeThursdayEvents = [
      { name: 'Hora Feliz', type: 'blessing', duration: 120, factor: 2.0, points: 0 },
      { name: 'Bendición', type: 'blessing', duration: 600, factor: 2.0, points: 0 }
    ];
    const report = getThursdayReport(state, 0).join('\n');
    expect(report).toContain('• Hora Feliz (×2 CPS) — quedan 2 min 0 s · al terminar: sin premio');
    expect(report).toContain('• Bendición (×2 CPS) — quedan 10 min 0 s · al terminar: sin premio');
  });

  it('durante el Finde muestra solo el panel de Finde, sin sección de eventos', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.fridayUnlocked = true;
    state.fridayLevel = 1;
    state.favorOficina = 45;
    state.fridayEndTime = 600000; // 10 minutos desde now = 0
    const report = getThursdayReport(state, 0);
    expect(report).toEqual([
      '🍹 BUEN FINDE ACTIVO — CPS ×3 | quedan 10:00',
      'Favor de Oficina: 45/200 | Nivel 1 de Finde (1 Jueves exitoso)',
      'Al terminar volvés al jueves a las 09:00 con 0 puntos. El nivel 1 se conserva.'
    ]);
    expect(report.join('\n')).not.toContain('Eventos activos:');
    expect(report.join('\n')).not.toContain('/120');
  });

  it('panel y HUD comparten el predicado Finde: al expirar vuelve al panel del Jueves', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.fridayUnlocked = true;
    state.fridayLevel = 1;
    state.fridayEndTime = 1000;
    // Borde exacto: sigue activo solo mientras `fridayEndTime > now`.
    expect(isFridayActive(state, 999)).toBe(true);
    expect(isFridayActive(state, 1000)).toBe(false);
    const report = getThursdayReport(state, 1000);
    expect(report[0]).toBe('⏰ FELIZ JUEVES — 09:00 (faltan 15h 00m · ~30 min reales)');
    expect(report.join('\n')).not.toContain('BUEN FINDE ACTIVO');
  });

  it('usa el hito de nivel máximo después del nivel 5', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.fridayLevel = 5;
    const report = getThursdayReport(state, 0);
    expect(report[report.length - 1]).toBe('Nivel máximo (5) · Finde de exhibición.');
  });

  it('explica cómo se desbloquea cuando todavía está bloqueado', () => {
    const state = createInitialState();
    const report = getThursdayReport(state, 0);
    expect(report[0]).toBe('⏰ El Feliz Jueves se abre al derrotar a los 6 jefes y llegar a 100.000 de café total.');
    expect(report[1]).toBe('Te faltan 6 jefes y 100000 café.');
  });

  it('O17: agrega el equivalente en tiempo real del reloj del Jueves', () => {
    expect(formatRealMinutes(15 * 3600)).toBe('~30 min reales');
    expect(formatRealMinutes(3600)).toBe('~2 min reales');

    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    const report = getThursdayReport(state, 0);
    expect(report[0]).toBe('⏰ FELIZ JUEVES — 09:00 (faltan 15h 00m · ~30 min reales)');
  });

  it('O18: describe el nivel de Finde como Jueves exitosos', () => {
    expect(describeFridayLevel(0)).toBe('0 Jueves exitosos');
    expect(describeFridayLevel(1)).toBe('1 Jueves exitoso');
    expect(describeFridayLevel(3)).toBe('3 Jueves exitosos');
  });

  it('capea la visualización del nivel por encima de 5 sin tocar el valor interno', () => {
    expect(getFridayLevelDisplay(6)).toBe(5);
    expect(formatFridayLevel(6)).toBe('Nivel máximo (5) · Finde de exhibición');

    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.fridayLevel = 6;
    const report = getThursdayReport(state, 0);
    expect(report[1]).toBe('Buen Finde: 0/4200 puntos | Nivel máximo (5) · Finde de exhibición');
    expect(report[report.length - 1]).toBe('Nivel máximo (5) · Finde de exhibición.');
    expect(report.join('\n')).not.toContain('Nivel 6');
    expect(report.join('\n')).not.toContain('6 Jueves');
  });

  it('el cierre de un Jueves extra en nivel 5 muestra el tope visual', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = THURSDAY_START;
    state.fridayLevel = 5;
    state.buenFindePoints = getRequiredFridayPoints(state);
    const messages = completeThursday(state).join('\n');
    expect(state.fridayLevel).toBe(6);
    expect(messages).toContain('Nivel máximo (5) · Finde de exhibición');
    expect(messages).not.toContain('Nivel 6');
  });
});

describe('Roguelike (design §3)', () => {
  // Resuelve los 5 eventos con la misma opción y devuelve todos los mensajes.
  function playRun(state: GameState, risk: boolean, random: () => number, now = 0): string[] {
    const messages: string[] = [];
    for (let i = 0; i < ROGUE_EVENTS; i++) {
      messages.push(...processRoguelikeEvent(state, risk, random, now).messages);
    }
    return messages;
  }

  it('bloquea la entrada antes del nivel 3 de Finde y la abre en el nivel 3', () => {
    const locked = createInitialState();
    locked.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL - 1;
    const result = enterRoguelikeMode(locked, 0);
    expect(result.ok).toBe(false);
    expect(result.messages).toEqual([
      '🎮 El roguelike se abre al llegar al nivel 3 de Finde (3 Jueves exitosos).'
    ]);
    expect(locked.roguelikeModeActive).toBe(false);

    // POS-2: nivel 3 abre el roguelike aunque `postGameCompleted` (nivel 5) siga en false.
    const unlocked = createInitialState();
    unlocked.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    expect(unlocked.postGameCompleted).toBe(false);
    expect(enterRoguelikeMode(unlocked, 0).ok).toBe(true);
    expect(unlocked.roguelikeModeActive).toBe(true);
  });

  it('O21: safe solo recupera Reserva en Oportunidad de Boost (revisado, intencional §3.2)', () => {
    // Revisión O21: el diseño §3.2 define que "Cobrar el favor" recupera +10 RR.
    // El resto de las opciones `safe` siempre gastan Reserva, así que no hay cura
    // oculta: queda documentado y cubierto por test.
    const recoveries = ROGUE_EVENT_DEFS
      .filter(event => (event.safe.outcome?.reserve ?? 0) > 0)
      .map(event => ({ name: event.name, reserve: event.safe.outcome?.reserve }));
    expect(recoveries).toEqual([{ name: 'Oportunidad de Boost', reserve: 10 }]);
    for (const event of ROGUE_EVENT_DEFS) {
      if (event.name === 'Oportunidad de Boost') continue;
      expect(event.safe.outcome?.reserve ?? 0).toBeLessThanOrEqual(0);
    }
  });

  it('camino seguro completo: victoria con Reserva 20 y +2% CPS', () => {
    const state = createInitialState();
    state.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    const opening = enterRoguelikeMode(state, 0);
    expect(opening.ok).toBe(true);
    expect(opening.messages[0]).toBe('🎮 PARTIDA ROGUELIKE #1 — 5 eventos, 80 de Reserva.');
    expect(state.roguelikeResource).toBe(ROGUE_START_RESERVE);
    expect(state.roguelikeEventIndex).toBe(0);

    playRun(state, false, () => 0);

    expect(state.roguelikeResource).toBe(20);      // 80 −15 −10 −20 +10 −25
    expect(state.roguelikeScore).toBe(55);         // 10 +5 +15 +0 +25
    expect(state.roguelikeWins).toBe(1);
    expect(state.roguelikeDefeats).toBe(0);
    expect(state.roguelikeModeActive).toBe(false);
    expect(state.persistentBonuses.cps).toBeCloseTo(1.02, 10);
    // La Reserva es un recurso propio: no toca café ni total.
    expect(state.coffee).toBe(0);
    expect(state.totalCoffee).toBe(0);
  });

  it('la victoria imprime el cierre con Reserva, puntos y bonus acumulado', () => {
    const state = createInitialState();
    state.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    enterRoguelikeMode(state, 0);
    const messages = playRun(state, false, () => 0);
    expect(messages.join('\n')).toContain('🏁 PARTIDA GANADA: sobreviviste los 5 eventos con 20 de Reserva y 55 puntos.');
    expect(messages.join('\n')).toContain('Bonus permanente: +2% CPS. Bonus acumulado: +2%.');
  });

  it('el bonus de victoria se aplica en calculateEffectiveCPS', () => {
    const state = createInitialState();
    state.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    state.cps = 100;
    enterRoguelikeMode(state, 0);
    playRun(state, false, () => 0);
    expect(calculateEffectiveCPS(state, 0)).toBeCloseTo(102, 6);
  });

  it('derrota en los eventos 1-2-3-4: corta la run, no paga bonus y marca cooldown de 5 min', () => {
    const state = createInitialState();
    state.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    enterRoguelikeMode(state, 0);
    const messages: string[] = [];
    for (let i = 0; i < 4; i++) {
      messages.push(...processRoguelikeEvent(state, true, () => 0.99, 1000).messages);
      if (!state.roguelikeModeActive) break;
    }

    expect(state.roguelikeResource).toBe(-10);    // 80 −20 −25 −30 −15
    expect(state.roguelikeEventIndex).toBe(ROGUE_EVENTS); // run cerrada, sin evento pendiente
    expect(state.roguelikeModeActive).toBe(false);
    expect(state.roguelikeWins).toBe(0);
    expect(state.roguelikeDefeats).toBe(1);
    expect(state.persistentBonuses.cps).toBe(1);
    expect(messages.join('\n')).toContain('💀 PARTIDA PERDIDA en "Oportunidad de Boost": se te acabó la Reserva.');
    expect(messages.join('\n')).not.toContain('PARTIDA GANADA');
    expect(state.roguelikeCooldownUntil).toBe(1000 + ROGUE_DEFEAT_COOLDOWN_MS);
    expect(processRoguelikeEvent(state, true, () => 0.99, 1000).ok).toBe(false);
  });

  it('el retiro no paga bonus y deja cooldown de 10 min (anti-farm)', () => {
    const state = createInitialState();
    state.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    const now = 500000;
    for (let i = 0; i < 10; i++) {
      enterRoguelikeMode(state, now);
      retireRoguelikeRun(state, now);
    }

    expect(state.roguelikeWins).toBe(0);
    expect(state.roguelikeDefeats).toBe(0);
    expect(state.persistentBonuses.cps).toBe(1);
    expect(state.roguelikeRetired).toBe(1);      // solo la primera entrada prosperó
    expect(state.roguelikeEventIndex).toBe(ROGUE_EVENTS); // run cerrada: sin evento pendiente

    const blocked = enterRoguelikeMode(state, now + 1);
    expect(blocked.ok).toBe(false);
    expect(blocked.messages).toEqual(['⏳ La próxima partida está disponible en 10:00.']);

    expect(enterRoguelikeMode(state, now + ROGUE_RETIRE_COOLDOWN_MS).ok).toBe(true);
  });

  it('rechaza entrar con una run activa', () => {
    const state = createInitialState();
    state.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    enterRoguelikeMode(state, 0);
    const again = enterRoguelikeMode(state, 0);
    expect(again.ok).toBe(false);
    expect(again.messages).toEqual(['🎮 Ya hay una partida en curso. Terminála o retirate con "endrun".']);
  });

  it('sin run activa, risk/safe/endrun avisan que no hay partida', () => {
    const state = createInitialState();
    const expected = ['🎮 No hay partida roguelike activa. Escribí "rogue" para empezar.'];
    expect(processRoguelikeEvent(state, true, () => 0).messages).toEqual(expected);
    expect(processRoguelikeEvent(state, false, () => 0).messages).toEqual(expected);
    expect(retireRoguelikeRun(state, 0).messages).toEqual(expected);
  });

  it('cierra la run automáticamente al resolver el quinto evento', () => {
    const state = createInitialState();
    state.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    enterRoguelikeMode(state, 0);
    for (let i = 0; i < ROGUE_EVENTS - 1; i++) {
      processRoguelikeEvent(state, false, () => 0, 0);
      expect(state.roguelikeModeActive).toBe(true);
    }
    processRoguelikeEvent(state, false, () => 0, 0);
    expect(state.roguelikeModeActive).toBe(false);
    expect(state.roguelikeEventIndex).toBe(5);
  });

  it('el bonus acumulado se topa en +40%', () => {
    const state = createInitialState();
    state.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    for (let run = 0; run < 25; run++) {
      enterRoguelikeMode(state, run * 1000);
      playRun(state, false, () => 0);
    }
    expect(state.roguelikeWins).toBe(25);
    expect(state.persistentBonuses.cps).toBeCloseTo(1 + ROGUE_BONUS_CAP, 10);
    expect(state.persistentBonuses.cps).toBeLessThanOrEqual(1.4);
  });

  it('al tocar el tope +40% la victoria avisa y no suma CPS', () => {
    const state = createInitialState();
    state.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    // 20 victorias seguras × +2% = tope +40%.
    for (let run = 0; run < 20; run++) {
      enterRoguelikeMode(state, run * 1000);
      playRun(state, false, () => 0);
    }
    expect(state.persistentBonuses.cps).toBeCloseTo(1 + ROGUE_BONUS_CAP, 10);

    enterRoguelikeMode(state, 20000);
    const victory = playRun(state, false, () => 0).join('\n');
    expect(victory).toContain('Bonus permanente: +0% CPS. Bonus acumulado: +40%.');
    expect(victory).toContain('Tope de +40% alcanzado: esta victoria ya no suma CPS.');
    expect(state.roguelikeWins).toBe(21);
    expect(state.persistentBonuses.cps).toBeCloseTo(1 + ROGUE_BONUS_CAP, 10);
  });

  it('camino de riesgo esperado: Reserva 42,25 y score 78,75 → +4%', () => {
    let reserve = ROGUE_START_RESERVE;
    let points = 0;
    for (const event of ROGUE_EVENT_DEFS) {
      const chance = event.risk.chance ?? 0;
      reserve += chance * (event.risk.good?.reserve ?? 0) + (1 - chance) * (event.risk.bad?.reserve ?? 0);
      points += chance * (event.risk.good?.points ?? 0) + (1 - chance) * (event.risk.bad?.points ?? 0);
    }
    expect(reserve).toBeCloseTo(42.25, 10);
    expect(points).toBeCloseTo(78.75, 10);
    expect(points).toBeGreaterThanOrEqual(ROGUE_HIGH_SCORE);

    // Los 5 `risk` acertados son el máximo teórico (145 puntos) y pagan +4%.
    const state = createInitialState();
    state.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    enterRoguelikeMode(state, 0);
    playRun(state, true, () => 0);
    expect(state.roguelikeResource).toBe(110);
    expect(state.roguelikeScore).toBe(145);
    expect(state.persistentBonuses.cps).toBeCloseTo(1.04, 10);
  });
});

describe('Acciones y combate', () => {
  it('mail, work y donate otorgan recursos y respetan cooldowns', () => {
    const state = createInitialState();
    expect(sendMail(state, 200000).ok).toBe(true);
    expect(state.coffee).toBe(50);
    expect(sendMail(state, 200001).ok).toBe(false);
    expect(work(state, 300000).ok).toBe(true);
    state.coffee = 200;
    expect(donate(state, 400000).ok).toBe(true);
    expect(state.coffee).toBe(100);
  });

  it('derrota a un monstruo en la dungeon', () => {
    const state = createInitialState();
    state.charisma = 100;
    state.coffeeStrength = 100;
    enterDungeon(state, 'salaReuniones');
    movePlayer(state, -1, 0); // se mueve al monstruo en (1,2)
    let now = 100000;
    for (let i = 0; i < 5 && state.currentMonster; i++) {
      fightMonster(state, now);
      now += 2000;
    }
    expect(state.currentMonster).toBeNull();
    expect(state.coffee).toBeGreaterThan(0);
  });

  it('derrota al boss del acto', () => {
    const state = createInitialState();
    state.charisma = 500;
    state.coffeeStrength = 500;
    enterDungeon(state, 'salaReuniones');
    state.currentBoss = { ...state.bosses[0] };
    let now = 100000;
    for (let i = 0; i < 5 && state.currentBoss; i++) {
      fightBoss(state, now);
      now += 3000;
    }
    expect(state.defeatedBosses).toContain('Damián Rebelde');
  });

  it('no ataca al monstruo a distancia al moverse fuera de su tile', () => {
    const state = createInitialState();
    state.charisma = 100;
    state.coffeeStrength = 100;
    enterDungeon(state, 'salaReuniones');
    movePlayer(state, -1, 0); // pisa el monstruo en (1,2)
    expect(state.currentMonster?.name).toBe('Actitud Tóxica');
    movePlayer(state, 1, 0); // vuelve al inicio, tile '.'
    movePlayer(state, 1, 0); // se aleja más: ya no está adyacente al M en (1,2)
    expect(state.currentMonster).toBeNull();
    expect(fightMonster(state, 100000).ok).toBe(false);
    expect(state.coffee).toBe(0); // no golpeó a distancia
  });

  it('el daño al boss y al monstruo persiste al salir y reentrar', () => {
    const state = createInitialState();
    state.charisma = 100;
    state.coffeeStrength = 100;
    state.totalCoffee = INITIAL_BOSSES[0].spawnAt;
    enterDungeon(state, 'salaReuniones');

    movePlayer(state, 0, -1); // boss en (2,1)
    expect(state.currentBoss).not.toBeNull();
    fightBoss(state, 100000);
    const bossDamage = Math.max(BOSS_DAMAGE_MIN, Math.floor(200 * BOSS_DAMAGE_FACTOR));
    expect(state.bosses[0].health).toBe(200 - bossDamage);

    movePlayer(state, 0, 1);
    movePlayer(state, -1, 0); // monstruo en (1,2)
    fightMonster(state, 200000);
    const monsterDamage = Math.max(MONSTER_DAMAGE_MIN, Math.floor(200 * MONSTER_DAMAGE_FACTOR));
    expect(state.currentMonster?.health).toBe(100 - monsterDamage);

    exitDungeon(state);
    enterDungeon(state, 'salaReuniones');

    const bossEncounter = movePlayer(state, 0, -1);
    expect(state.currentBoss?.health).toBe(200 - bossDamage);
    expect(bossEncounter.messages.join(' ')).toContain(`conserva ${200 - bossDamage}/200 HP`);

    movePlayer(state, 0, 1);
    movePlayer(state, -1, 0);
    expect(state.currentMonster?.health).toBe(100 - monsterDamage);
  });

  it('exit fuera de mazmorra no miente ni muta', () => {
    const state = createInitialState();
    const result = exitDungeon(state);
    expect(result.ok).toBe(false);
    expect(result.messages.join(' ')).toContain('No estás en una mazmorra');
    expect(state.inDungeon).toBe(false);
    expect(state.currentDungeonKey).toBeNull();
    expect(state.currentBoss).toBeNull();
    expect(state.currentMonster).toBeNull();
  });

  it('matar un boss otorga la clave real del logro y no el texto', () => {
    const state = createInitialState();
    state.charisma = 500;
    state.coffeeStrength = 500;
    enterDungeon(state, 'salaReuniones');
    state.currentBoss = { ...state.bosses[0] };
    const result = fightBoss(state, 100000);
    expect(state.achievements).toContain('Primer Derrotado');
    expect(state.achievements.some(entry => entry.startsWith('Derrotaste a '))).toBe(false);
    expect(result.messages.join(' ')).toContain('LOGRO');
  });

  it('bendición y café de emergencia se pagan con Favor de Oficina', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = THURSDAY_START;
    state.favorOficina = BLESSING_COST_FO + EMERGENCY_COST_FO;
    state.buenFindePoints = 500;
    expect(useBlessing(state).ok).toBe(true);
    expect(state.favorOficina).toBe(EMERGENCY_COST_FO);
    expect(emergencyCoffee(state).ok).toBe(true);
    expect(state.favorOficina).toBe(0);
    expect(state.buenFindePoints).toBe(500);
  });

  it('endFriday vuelve al jueves', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.fridayUnlocked = true;
    const messages = endFriday(state);
    expect(state.fridayUnlocked).toBe(false);
    expect(state.thursdayTime).toBe(32400);
    expect(messages.join(' ')).toContain('Buen Finde');
  });

  it('reloj y desbloqueo del jueves', () => {
    const state = createInitialState();
    state.thursdayTime = 3600 * 9 + 60 * 30;
    expect(getThursdayClock(state)).toBe('09:30');
    state.totalCoffee = 100000;
    state.defeatedBosses = INITIAL_BOSSES.map(b => b.name);
    expect(checkThursdayUnlock(state).length).toBeGreaterThan(0);
    expect(toggleThursday(state).ok).toBe(true);
  });

  it('checkAchievements acumula logros nuevos', () => {
    const state = createInitialState();
    state.totalCoffee = 100;
    const unlocked = checkAchievements(state);
    expect(unlocked.length).toBeGreaterThan(0);
    expect(state.achievements).toContain('Primeros 100 granos');
  });
});

describe('Slice 1: combate adyacente y legible', () => {
  it('engageAdjacentEnemy engancha monstruo al oeste y fight ataca en el mismo comando', () => {
    const state = createInitialState();
    enterDungeon(state, 'salaReuniones');
    movePlayer(state, 0, 0); // start (2,2), monster at (1,2) west
    const result = fightMonster(state, 100000);
    expect(result.ok).toBe(true);
    expect(state.currentMonster?.name).toBe('Actitud Tóxica');
    expect(result.messages.join('\n')).toContain('Enganchaste a Actitud Tóxica');
    expect(result.messages.join('\n')).toMatch(/⚔️ Atacás a Actitud Tóxica: -\d+ HP\. Vos \d+\/\d+ · Actitud Tóxica \d+\/100\./);
  });

  it('engageAdjacentEnemy engancha en las 4 direcciones', () => {
    // Monstruo "Actitud Tóxica" en (1,2) de salaReuniones: #M@E# / fila 2 = # M P E #
    const cases = [
      { name: 'oeste', pos: { x: 2, y: 2 } }, // jugador al este del M
      { name: 'este', pos: { x: 0, y: 2 } },  // jugador al oeste del M (tile '.')
      { name: 'norte', pos: { x: 1, y: 3 } }, // jugador al sur del M? (1,3) es '#', inválido
    ];
    // Posiciones reales adyacentes a M en (1,2): (0,2)='.', (2,2)='P/start', (1,1)='B', (1,3)='#'
    // Solo 3 adyacencias válidas en salaReuniones; la 4ta se prueba en cafeteriaOscura.
    const valid = [
      { dir: 'desde el este', pos: { x: 2, y: 2 } },
      { dir: 'desde el oeste', pos: { x: 0, y: 2 } },
      { dir: 'desde el norte', pos: { x: 1, y: 1 }, expectBoss: false }, // (1,1) es B en mapa, pero playerPos se fuerza; engage mira adyacencia desde pos
    ];
    // desde el norte: player at (1,1) está sobre B, no usar. Mejor: usar cafeteriaOscura M at (1,3) con adyacentes (1,2),(2,3),(1,4 inválido), (0,3 inválido)
    const sala = [
      { dir: 'oeste->M', pos: { x: 2, y: 2 } }, // M al oeste
      { dir: 'este->M', pos: { x: 0, y: 2 } },  // M al este
    ];
    for (const c of sala) {
      const state = createInitialState();
      state.charisma = 100; state.coffeeStrength = 100;
      enterDungeon(state, 'salaReuniones');
      state.playerPos = c.pos;
      state.currentMonster = null; state.currentBoss = null;
      const r = fightMonster(state, 100000);
      expect(r.ok, c.dir).toBe(true);
      expect(state.currentMonster?.name, c.dir).toBe('Actitud Tóxica');
      expect(r.messages.join('\n')).toContain('Enganchaste a Actitud Tóxica');
    }

    // cafeteriaOscura: M at (1,3), M at (2,1). Usamos M at (2,1): adyacentes válidos (1,1)='.', (3,1)='.', (2,2)='.', (2,0)='#'
    const caf = [
      { dir: 'norte->M', pos: { x: 2, y: 2 } }, // M al norte en (2,1)
      { dir: 'sur->M', pos: { x: 2, y: 0 } },   // (2,0) es '#', no válido - skip
      { dir: 'oeste->M', pos: { x: 3, y: 1 } }, // M al oeste
      { dir: 'este->M', pos: { x: 1, y: 1 } },  // M al este
    ].filter(c => c.dir !== 'sur->M');
    for (const c of caf) {
      const state = createInitialState();
      state.charisma = 100; state.coffeeStrength = 100;
      state.defeatedBosses = ['Damián Rebelde'];
      state.totalCoffee = 4000;
      enterDungeon(state, 'cafeteriaOscura');
      state.playerPos = c.pos;
      state.currentMonster = null; state.currentBoss = null;
      const r = fightMonster(state, 100000);
      expect(r.ok, c.dir).toBe(true);
      expect(state.currentMonster?.name, c.dir).toBe('Delirio Administrativo');
    }

    // sur->M: cafeteriaOscura M at (1,3), player at (1,2) tiene M al sur
    const sur = createInitialState();
    sur.charisma = 100; sur.coffeeStrength = 100;
    sur.defeatedBosses = ['Damián Rebelde']; sur.totalCoffee = 4000;
    enterDungeon(sur, 'cafeteriaOscura');
    sur.playerPos = { x: 1, y: 2 };
    sur.currentMonster = null; sur.currentBoss = null;
    const rSur = fightMonster(sur, 100000);
    expect(rSur.ok).toBe(true);
    expect(sur.currentMonster?.name).toBe('Delirio Administrativo');
  });

  it('sin adyacente en mazmorra no dice "Usá explore"', () => {
    const state = createInitialState();
    enterDungeon(state, 'salaReuniones');
    state.playerPos = { x: 3, y: 3 }; // far from M at (1,2) and B at (2,1)
    const result = fightMonster(state, 100000);
    expect(result.ok).toBe(false);
    expect(result.messages.join(' ')).not.toContain('Usá "explore"');
    expect(result.messages.join(' ')).toContain('No tenés ningún enemigo al lado');
  });

  it('no engancha enemigo a distancia ni a través de pared', () => {
    const state = createInitialState();
    enterDungeon(state, 'salaReuniones');
    state.playerPos = { x: 3, y: 2 }; // two tiles away east of M at (1,2), no wall but distance 2
    const result = fightMonster(state, 100000);
    expect(result.ok).toBe(false);
    expect(state.currentMonster).toBeNull();
  });

  it('jefe adyacente se engancha y pelea', () => {
    const state = createInitialState();
    state.charisma = 10;
    state.coffeeStrength = 10;
    state.totalCoffee = state.bosses[0].spawnAt;
    enterDungeon(state, 'salaReuniones');
    state.playerPos = { x: 2, y: 2 }; // adjacent south of boss at (2,1)
    const result = fightBoss(state, 100000);
    expect(result.ok).toBe(true);
    expect(result.messages.join('\n')).toContain('Enganchaste a Damián Rebelde');
    expect(result.messages.join('\n')).toMatch(/⚔️ Atacás a Damián Rebelde: -\d+ HP\. Vos \d+\/\d+ · Damián Rebelde \d+\/200\./);
  });

  it('contrataque se narra y no ocurre si el enemigo muere', () => {
    const state = createInitialState();
    state.charisma = 100;
    state.coffeeStrength = 100;
    enterDungeon(state, 'salaReuniones');
    movePlayer(state, -1, 0);
    const before = state.playerHealth;
    let result = fightMonster(state, 100000);
    expect(result.messages.join('\n')).toMatch(/💥 Actitud Tóxica contraataca: -\d+ HP\. Vos \d+\/\d+ · Actitud Tóxica \d+\/100\./);
    expect(state.playerHealth).toBeLessThan(before);

    const kill = createInitialState();
    kill.charisma = 500;
    kill.coffeeStrength = 500;
    enterDungeon(kill, 'salaReuniones');
    movePlayer(kill, -1, 0);
    kill.currentMonster!.health = 1;
    const killResult = fightMonster(kill, 200000);
    expect(killResult.messages.join('\n')).not.toContain('contraataca');
  });

  it('cooldown incluye turno y segundos', () => {
    const state = createInitialState();
    state.charisma = 10; state.coffeeStrength = 10;
    enterDungeon(state, 'salaReuniones');
    movePlayer(state, -1, 0);
    fightMonster(state, 100000);
    const cd = fightMonster(state, 100500);
    expect(cd.messages[0]).toMatch(/⏳ Podés atacar en \d+s\./);
  });

  it('compra exitosa informa costo, saldo y CPS', () => {
    const state = createInitialState();
    state.coffee = 50;
    state.totalCoffee = 50;
    const result = buyUpgrade(state, 'upgrade1');
    expect(result.ok).toBe(true);
    expect(result.messages[0]).toMatch(/🛒 Compraste Máquina Verde por 10 café\. Te quedan 40\. CPS: 1\./);
  });
});

describe('Combate con riesgo (design §9.1)', () => {
  function enterWithBoss(index: number): { state: GameState; boss: typeof INITIAL_BOSSES[number] } {
    const state = createInitialState();
    state.defeatedBosses = INITIAL_BOSSES.slice(0, index).map(boss => boss.name);
    const boss = state.bosses[index];
    state.totalCoffee = boss.spawnAt;
    state.charisma = boss.act * 10;
    state.coffeeStrength = boss.act * 20;
    enterDungeon(state, boss.dungeon);
    state.currentBoss = { ...boss };
    return { state, boss };
  }

  it('la vida máxima se deriva de carisma + fuerza y se restaura al entrar', () => {
    const state = createInitialState();
    expect(getPlayerMaxHealth(state)).toBe(PLAYER_BASE_HEALTH);
    state.charisma = 10;
    state.coffeeStrength = 20;
    expect(getPlayerMaxHealth(state)).toBe(100 + PLAYER_HEALTH_PER_STAT * 30);
    state.playerHealth = 1;
    state.totalCoffee = INITIAL_BOSSES[0].spawnAt;
    enterDungeon(state, 'salaReuniones');
    expect(state.playerHealth).toBe(getPlayerMaxHealth(state));
  });

  it('tabla de §9.1: golpes y vida final con las estadísticas del acto', () => {
    const expected = [
      { index: 0, hits: 12, health: 151 },
      { index: 1, hits: 12, health: 268 },
      { index: 2, hits: 12, health: 385 },
      { index: 3, hits: 14, health: 466 },
      { index: 4, hits: 17, health: 514 },
      { index: 5, hits: 28, health: 352 }
    ];
    for (const row of expected) {
      const { state, boss } = enterWithBoss(row.index);
      let hits = 0;
      let now = 100000;
      while (state.currentBoss && hits < 200) {
        fightBoss(state, now);
        hits += 1;
        now += 2000;
      }
      expect(`${boss.name}: ${hits}`).toBe(`${boss.name}: ${row.hits}`);
      expect(state.defeatedBosses).toContain(boss.name);
      expect(state.playerHealth).toBe(row.health);
      expect(state.playerHealth).toBeGreaterThan(0);
    }
  });

  it('la derrota resetea el combate de la mazmorra y no toca café', () => {
    const state = createInitialState();
    state.totalCoffee = INITIAL_BOSSES[0].spawnAt;
    enterDungeon(state, 'salaReuniones');
    state.currentBoss = { ...state.bosses[0] };
    const coffeeBefore = state.coffee;
    const totalBefore = state.totalCoffee;

    let hits = 0;
    let now = 100000;
    while (state.currentBoss && hits < 200) {
      fightBoss(state, now);
      hits += 1;
      now += 2000;
    }

    // El 12.º golpe derrota al jugador y la mazmorra vuelve a vida máxima.
    expect(hits).toBe(12);
    expect(state.bosses[0].health).toBe(INITIAL_BOSSES[0].maxHealth);
    expect(state.currentBoss).toBeNull();
    expect(state.inDungeon).toBe(false);
    expect(state.currentDungeonKey).toBeNull();
    expect(state.playerHealth).toBe(getPlayerMaxHealth(state));
    expect(state.coffee).toBe(coffeeBefore);
    expect(state.totalCoffee).toBe(totalBefore);
    expect(state.defeatedBosses).toHaveLength(0);

    // Re-entrar: el jefe vuelve a estar a vida máxima.
    enterDungeon(state, 'salaReuniones');
    expect(state.bosses[0].health).toBe(INITIAL_BOSSES[0].maxHealth);
  });

  it('con 10/20 de estadísticas Damián cae en 12 golpes con vida de sobra', () => {
    const { state } = enterWithBoss(0);
    let hits = 0;
    let now = 100000;
    while (state.currentBoss && hits < 200) {
      fightBoss(state, now);
      hits += 1;
      now += 2000;
    }
    expect(getPlayerDamage(state, true)).toBe(18);
    expect(hits).toBe(12);
    expect(state.playerHealth).toBe(151);
  });

  it('el contrataque usa el acto de la mazmorra y no el acto global', () => {
    const state = createInitialState();
    // Acto global 6, pero Damián (acto 1) sigue vivo: sus monstruos y él pegan como acto 1.
    state.defeatedBosses = INITIAL_BOSSES.slice(1).map(boss => boss.name);
    expect(getCurrentAct(state)).toBe(6);
    state.totalCoffee = INITIAL_BOSSES[0].spawnAt;
    enterDungeon(state, 'salaReuniones');
    const maxHealth = getPlayerMaxHealth(state);

    movePlayer(state, -1, 0); // monstruo en (1,2)
    fightMonster(state, 100000);
    expect(state.playerHealth).toBe(maxHealth - (MONSTER_COUNTER_BASE + MONSTER_COUNTER_PER_ACT * 1));

    movePlayer(state, 1, 0);
    state.currentBoss = { ...state.bosses[0] };
    fightBoss(state, 200000);
    expect(state.playerHealth).toBe(
      maxHealth - (MONSTER_COUNTER_BASE + MONSTER_COUNTER_PER_ACT * 1) - (BOSS_COUNTER_BASE + BOSS_COUNTER_PER_ACT * 1)
    );
  });

  it('el golpe que mata no recibe contrataque', () => {
    const state = createInitialState();
    state.charisma = 100;
    state.coffeeStrength = 100;
    state.totalCoffee = INITIAL_BOSSES[0].spawnAt;
    enterDungeon(state, 'salaReuniones');
    const maxHealth = getPlayerMaxHealth(state);
    state.currentBoss = { ...state.bosses[0], health: 10 };
    fightBoss(state, 100000);
    expect(state.defeatedBosses).toContain('Damián Rebelde');
    expect(state.playerHealth).toBe(maxHealth);

    const monsterState = createInitialState();
    monsterState.charisma = 100;
    monsterState.coffeeStrength = 100;
    monsterState.totalCoffee = INITIAL_BOSSES[0].spawnAt;
    enterDungeon(monsterState, 'salaReuniones');
    const monsterMaxHealth = getPlayerMaxHealth(monsterState);
    movePlayer(monsterState, -1, 0);
    monsterState.currentMonster = { ...monsterState.currentMonster!, health: 10 };
    fightMonster(monsterState, 100000);
    expect(monsterState.currentMonster).toBeNull();
    expect(monsterState.playerHealth).toBe(monsterMaxHealth);
  });

  it('la derrota por monstruo expulsa, restaura la vida y reinicia su HP', () => {
    const state = createInitialState();
    state.defeatedBosses = INITIAL_BOSSES.slice(0, 4).map(boss => boss.name); // acto 5
    state.totalCoffee = 50000;
    enterDungeon(state, 'posadaPerros');
    movePlayer(state, 0, -1);
    movePlayer(state, 0, -1);
    movePlayer(state, 0, -1);
    movePlayer(state, -1, 0);
    movePlayer(state, 0, -1); // monstruo en (2,1)
    expect(state.currentMonster?.name).toBe('Niebla Tóxica');
    const healthKey = 'posadaPerros:2:1';

    let hits = 0;
    let now = 100000;
    let messages: string[] = [];
    while (state.inDungeon && hits < 50) {
      messages = fightMonster(state, now).messages;
      hits += 1;
      now += 2000;
    }

    const damage = Math.max(MONSTER_DAMAGE_MIN, Math.floor(0 * MONSTER_DAMAGE_FACTOR));
    expect(hits).toBe(9);
    expect(state.dungeonMonsterHealth[healthKey]).toBeUndefined();
    expect(state.inDungeon).toBe(false);
    expect(state.currentMonster).toBeNull();
    expect(state.playerHealth).toBe(100);
    expect(state.coffee).toBe(0);
    expect(messages.join('\n')).toContain('💀 Te quedaste sin fuerzas. Niebla Tóxica te saca de Posada de los Perros.');
    expect(messages.join('\n')).toContain('la mazmorra reinicia su combate');
  });
});

describe('Progreso offline (O2 final)', () => {
  const lastSeen = 1_000_000;

  function savedState(cps = 10, totalCoffee = 0, persistent = 1): GameState {
    const state = createInitialState();
    state.cps = cps;
    state.persistentBonuses.cps = persistent;
    state.totalCoffee = totalCoffee;
    state.lastSeen = lastSeen;
    return state;
  }

  function defeat(state: GameState, count: number): void {
    state.defeatedBosses = INITIAL_BOSSES.slice(0, count).map(boss => boss.name);
  }

  it('post-game sin jefes paga 50% del CPS y usa el tope de 8 h', () => {
    const state = savedState(10, 100000, 1.2);
    defeat(state, INITIAL_BOSSES.length);
    const messages = applyOfflineProgress(state, lastSeen + 10 * 3600 * 1000);

    expect(state.coffee).toBe(172800);
    expect(state.totalCoffee).toBe(100000 + 172800);
    expect(messages[0]).toContain('Volviste después de 10 h 00 m');
    expect(messages[0]).toContain('Tope aplicado: 8 h por ser post-game');
    expect(messages[1]).toBe('CPS offline: 6/s (50% del CPS base + bonus permanente; sin buffs temporales).');
  });

  it('el tope por jefe pendiente se aplica siempre y muestra la ausencia real', () => {
    const state = savedState(4, 0);
    // 3 días con CPS 4 darían 115.200 a tasa completa: el gate del jefe lo corta.
    const messages = applyOfflineProgress(state, lastSeen + 3 * 24 * 3600 * 1000);
    expect(state.coffee).toBe(3000);
    expect(state.totalCoffee).toBe(3000);
    expect(getPendingBoss(state)?.name).toBe('Damián Rebelde');
    expect(messages[0]).toContain('Volviste después de 3 días');
    expect(messages[0]).toContain('+3.000 café');
    expect(messages[0]).toContain('Tope aplicado: el café que faltaba para Damián Rebelde');
    expect(messages[0]).not.toContain('8 h');
  });

  it('si el jefe ya está disponible el tope es 30 min, no 8 h', () => {
    const state = savedState(4, 3000);
    const messages = applyOfflineProgress(state, lastSeen + 3 * 24 * 3600 * 1000);
    // 30 min × 2/s (50% de CPS 4).
    expect(state.coffee).toBe(3600);
    expect(state.totalCoffee).toBe(6600);
    expect(messages[0]).toContain('Tope aplicado: 30 min porque el próximo jefe ya está disponible');
    expect(messages[0]).not.toContain('8 h');
  });

  it('aplica 2 h de tope con 0–1 jefes derrotados', () => {
    const state = savedState(0.1, 0);
    const messages = applyOfflineProgress(state, lastSeen + 10 * 3600 * 1000);
    expect(state.coffee).toBeCloseTo(360, 5);
    expect(messages[0]).toContain('Tope aplicado: 2 h por el tope del acto (0–1 jefes derrotados)');
  });

  it('aplica 4 h de tope con 2–3 jefes derrotados', () => {
    const state = savedState(0.1, 5000);
    defeat(state, 2);
    const messages = applyOfflineProgress(state, lastSeen + 10 * 3600 * 1000);
    expect(state.coffee).toBeCloseTo(720, 5);
    expect(messages[0]).toContain('Tope aplicado: 4 h por el tope del acto (2–3 jefes derrotados)');
  });

  it('aplica 6 h de tope con 4–5 jefes derrotados', () => {
    const state = savedState(0.1, 5000);
    defeat(state, 4);
    const messages = applyOfflineProgress(state, lastSeen + 10 * 3600 * 1000);
    expect(state.coffee).toBeCloseTo(1080, 5);
    expect(messages[0]).toContain('Tope aplicado: 6 h por el tope del acto (4–5 jefes derrotados)');
  });

  it('antes de 60 s no acredita nada ni muestra mensaje', () => {
    const state = savedState();
    expect(applyOfflineProgress(state, lastSeen + 30 * 1000)).toEqual([]);
    expect(state.coffee).toBe(0);
    expect(state.totalCoffee).toBe(0);
    expect(state.lastSeen).toBe(lastSeen + 30 * 1000);
  });

  it('sin lastSeen (partida nueva o save migrado) no hay catch-up', () => {
    const state = savedState();
    state.lastSeen = null;
    expect(applyOfflineProgress(state, lastSeen + 10 * 3600 * 1000)).toEqual([]);
    expect(state.coffee).toBe(0);
    expect(state.lastSeen).toBeNull();
  });

  it('lastSeen 0 es inválido y no regala horas (O27)', () => {
    const state = savedState();
    state.lastSeen = 0;
    expect(applyOfflineProgress(state, lastSeen + 10 * 3600 * 1000)).toEqual([]);
    expect(state.coffee).toBe(0);
    expect(state.lastSeen).toBeNull();
  });

  it('O13: si la ausencia arrancó durante el Finde no acredita café ni extiende el temporizador', () => {
    const state = savedState(10, 100000);
    defeat(state, INITIAL_BOSSES.length);
    state.fridayUnlocked = true;
    state.fridayEndTime = lastSeen + 5 * 60 * 1000;
    const endBefore = state.fridayEndTime;
    const messages = applyOfflineProgress(state, lastSeen + 10 * 3600 * 1000);

    expect(state.coffee).toBe(0);
    expect(state.totalCoffee).toBe(100000);
    expect(state.fridayEndTime).toBe(endBefore); // el Finde no gana tiempo por la ausencia
    expect(state.lastSeen).toBe(lastSeen + 10 * 3600 * 1000);
    expect(messages.join(' ')).toContain('La ausencia empezó durante el Buen Finde');
    expect(messages.join(' ')).toContain('no se acredita café offline');
  });

  it('O13: sin Finde la misma ausencia sí acredita café (control)', () => {
    const state = savedState(10, 100000);
    defeat(state, INITIAL_BOSSES.length);
    const messages = applyOfflineProgress(state, lastSeen + 60 * 60 * 1000);
    expect(state.coffee).toBe(18000);
    expect(messages.join(' ')).not.toContain('Buen Finde');
  });
});

describe('Catch-up por suspensión (O1)', () => {
  const now = 2_000_000;

  it('acredita el tiempo ausente una sola vez', () => {
    const state = createInitialState();
    state.cps = 10;
    state.totalCoffee = 3000;
    const messages = applySuspendedCredit(state, 59_000, now);
    // 59 s ausentes × 5/s (50% de CPS 10) = 295.
    expect(state.coffee).toBe(295);
    expect(state.lastSeen).toBe(now);
    expect(messages[0]).toContain('tiempo suspendido');
    // Segunda llamada sin tiempo nuevo: no vuelve a acreditar.
    expect(applySuspendedCredit(state, 0, now)).toEqual([]);
    expect(state.coffee).toBe(295);
  });

  it('acredita fracciones de gap en silencio (1–2,5 s)', () => {
    const state = createInitialState();
    state.cps = 10;
    expect(applySuspendedCredit(state, 500, now)).toEqual([]);
    expect(state.coffee).toBe(2.5);
  });

  it('aplica el tope de 8 h y el tope del próximo jefe', () => {
    const state = createInitialState();
    state.cps = 4;
    state.totalCoffee = 0;
    applySuspendedCredit(state, 3 * 24 * 3600 * 1000, now);
    expect(state.coffee).toBe(3000);
    expect(getPendingBoss(state)?.name).toBe('Damián Rebelde');
  });

  it('O13: no acredita si la suspensión arrancó con el Finde activo', () => {
    const state = createInitialState();
    state.cps = 10;
    state.totalCoffee = 3000;
    state.fridayUnlocked = true;
    state.fridayEndTime = now + 5 * 60 * 1000;
    const endBefore = state.fridayEndTime;
    const messages = applySuspendedCredit(state, 60_000, now);
    expect(state.coffee).toBe(0);
    expect(state.totalCoffee).toBe(3000);
    expect(state.lastSeen).toBe(now);
    expect(state.fridayEndTime).toBe(endBefore);
    expect(messages.join(' ')).toContain('no se acredita café offline');
  });

  it('O13: las derivas sub-segundo con Finde activo no emiten aviso ni acreditan', () => {
    const state = createInitialState();
    state.cps = 10;
    state.totalCoffee = 3000;
    state.fridayUnlocked = true;
    state.fridayEndTime = now + 5 * 60 * 1000;
    for (let i = 0; i < 5; i++) {
      expect(applySuspendedCredit(state, 1, now + i * 1001)).toEqual([]);
    }
    expect(state.coffee).toBe(0);
    expect(state.totalCoffee).toBe(3000);
  });
});

describe('Pulido P2 (design §9.4)', () => {
  it('donar a CPS 10 devuelve +225 (neto 125) y da +25% por 90 s', () => {
    const state = createInitialState();
    state.cps = 10;
    state.coffee = 200;
    const now = 500000;
    const result = donate(state, now);
    expect(result.messages).toEqual([
      '☕ Donación aceptada: -100 café, +25% CPS por 90 s.',
      'Retorno estimado: +225 café (neto 125).'
    ]);
    expect(state.coffee).toBe(100);
    expect(calculateEffectiveCPS(state, now + 1)).toBeCloseTo(12.5, 10);
    expect(calculateEffectiveCPS(state, now + DONATE_DURATION_MS)).toBeCloseTo(10, 10);
  });

  it('donar con CPS bajo avisa que pierde café', () => {
    const state = createInitialState();
    state.coffee = 200;
    const result = donate(state, 500000);
    expect(result.messages).toEqual([
      '☕ Donación aceptada: -100 café, +25% CPS por 90 s.',
      'Retorno estimado: +0 café (neto -100).',
      '⚠️ Con tu CPS actual, esta donación pierde café.'
    ]);
  });

  it('correo a CPS 100 da 3.050 y a CPS 0 da 50', () => {
    const state = createInitialState();
    state.cps = 100;
    expect(sendMail(state, 500000).messages).toEqual(['📧 Correo enviado: +3050 café.']);
    expect(state.coffee).toBe(3050);

    const intro = createInitialState();
    expect(sendMail(intro, 500000).messages).toEqual(['📧 Correo enviado: +50 café.']);
  });

  it('el cooldown de pelea informa los segundos en monstruo y jefe', () => {
    const state = createInitialState();
    state.charisma = 10;
    state.coffeeStrength = 10;
    enterDungeon(state, 'salaReuniones');
    movePlayer(state, -1, 0);
    expect(fightMonster(state, 100000).ok).toBe(true);
    expect(fightMonster(state, 100500).messages).toEqual(['⏳ Podés atacar en 1s.']);

    state.currentMonster = null;
    state.currentBoss = { ...state.bosses[0] };
    expect(fightBoss(state, 200000).ok).toBe(true);
    expect(fightBoss(state, 200500).messages).toEqual(['⏳ Podés atacar en 2s.']);
  });

  it('deserializeState restaura la vida del jugador al máximo (§9.1)', () => {
    const state = createInitialState();
    state.charisma = 10;
    state.coffeeStrength = 10; // vida máxima 200
    state.playerHealth = 3;
    expect(deserializeState(serializeState(state)).playerHealth).toBe(200);
  });
});

describe('Cierre de la historia (design §4.3 y §5.1)', () => {
  it('derrotar al 6.º jefe otorga Leyenda Cafetera y muestra su epílogo', () => {
    const state = createInitialState();
    state.charisma = 60;
    state.coffeeStrength = 60; // daño de jefe 72
    state.totalCoffee = 60000;
    state.defeatedBosses = INITIAL_BOSSES.slice(0, 5).map(boss => boss.name);
    enterDungeon(state, 'oficinaCentral');
    state.currentBoss = { ...state.bosses[5], health: 14 }; // muere de un golpe

    const result = fightBoss(state, 100000);

    expect(state.defeatedBosses).toContain('Lucía Final');
    expect(state.achievements).toContain('Leyenda Cafetera');
    expect(result.messages.join(' ')).toContain('LOGRO');
    expect(DIALOGUES[getLatestDialogueIndex(state)].title).toBe('Lucía Ha Sido Neutralizada');
  });

  it('"Lucía Ha Sido Neutralizada" no queda tapada por el anuncio del Acto 6', () => {
    const pending = createInitialState();
    pending.totalCoffee = 60000;
    pending.defeatedBosses = INITIAL_BOSSES.slice(0, 5).map(boss => boss.name);
    expect(DIALOGUES[getLatestDialogueIndex(pending)].title).toBe('Boss del Acto 6: Lucía Final');

    const complete = createInitialState();
    complete.totalCoffee = 62000; // 60.000 + la recompensa de Lucía
    complete.defeatedBosses = INITIAL_BOSSES.map(boss => boss.name);
    const epilogue = DIALOGUES[getLatestDialogueIndex(complete)];
    expect(epilogue.title).toBe('Lucía Ha Sido Neutralizada');
    expect(epilogue.requiresBosses).toBe(6);
  });
});

describe('Persistencia (Fase 4)', () => {
  it('round-trip con caracteres especiales', () => {
    const state = createInitialState();
    state.achievements = ['Logro, con coma', 'Logro "con" comillas'];
    const restored = deserializeState(serializeState(state));
    expect(restored.achievements).toEqual(state.achievements);
  });

  it('migra un guardado viejo sin versión', () => {
    const legacy = JSON.stringify({ coffee: 500, totalCoffee: 4000, cps: 10, defeatedBosses: ['Damián Rebelde'] });
    const state = deserializeState(legacy);
    expect(state.saveVersion).toBeGreaterThanOrEqual(2);
    expect(state.coffee).toBe(500);
    expect(getCurrentAct(state)).toBe(2);
  });

  it('normaliza valores inválidos', () => {
    const state = createInitialState();
    state.coffee = NaN as unknown as number;
    validateGameValues(state);
    expect(Number.isFinite(state.coffee)).toBe(true);
  });

  it('devuelve la cantidad de correcciones aplicadas', () => {
    const clean = createInitialState();
    expect(validateGameValues(clean)).toBe(0);

    const broken = createInitialState();
    broken.coffee = NaN as unknown as number;
    broken.fridayLevel = -5 as unknown as number;
    expect(validateGameValues(broken)).toBeGreaterThanOrEqual(2);
  });

  it('el daño al boss sobrevive a serializeState/deserializeState', () => {
    const state = createInitialState();
    state.charisma = 100;
    state.coffeeStrength = 100;
    state.totalCoffee = INITIAL_BOSSES[0].spawnAt;
    enterDungeon(state, 'salaReuniones');
    state.currentBoss = { ...state.bosses[0] };
    fightBoss(state, 100000);
    const damaged = state.bosses[0].health;
    expect(damaged).toBe(200 - Math.max(BOSS_DAMAGE_MIN, Math.floor(200 * BOSS_DAMAGE_FACTOR)));

    const restored = deserializeState(serializeState(state));
    expect(restored.bosses[0].health).toBe(damaged);
    expect(restored.currentBoss?.name).toBe(state.bosses[0].name);
    expect(restored.inDungeon).toBe(true);
  });

  it('un save v2 viejo carga sin explotar y sin perder progreso', () => {
    const legacy = JSON.stringify({
      saveVersion: 2,
      coffee: 500,
      totalCoffee: 4000,
      cps: 10,
      charisma: 5,
      coffeeStrength: 5,
      achievements: ['Primeros 100 granos'],
      defeatedBosses: ['Damián Rebelde'],
      bosses: INITIAL_BOSSES,
      currentDialogueIndex: 8
    });
    const state = deserializeState(legacy);
    expect(state.saveVersion).toBe(SAVE_VERSION);
    expect(state.coffee).toBe(500);
    expect(state.totalCoffee).toBe(4000);
    expect(getCurrentAct(state)).toBe(2);
    expect(state.dungeonMonsterHealth).toEqual({});
  });

  it('migra un save v2 del jueves al shape v6 sin perder progreso', () => {
    const v2 = {
      saveVersion: 2,
      coffee: 500,
      totalCoffee: 100000,
      cps: 10,
      charisma: 4,
      defeatedBosses: ['Damián Rebelde', 'Crisis de Arganaraz'],
      thursdayModeUnlocked: true,
      thursdayTime: 40000,
      buenFindePoints: 700,
      fridayLevel: 1,
      fridayUnlocked: false,
      activeThursdayEvents: [
        { name: 'Reunión Improvisada', type: 'curse', duration: 1800, factor: 0.5 },
        { name: 'Evento Fantasma', type: 'curse', duration: 60, factor: 0.5 }
      ]
    };
    const state = deserializeState(JSON.stringify(v2));
    expect(state.saveVersion).toBe(SAVE_VERSION);
    expect(state.coffee).toBe(500);
    expect(state.totalCoffee).toBe(100000);
    expect(state.cps).toBe(10);
    expect(state.defeatedBosses).toHaveLength(2);
    expect(getCurrentAct(state)).toBe(3);
    expect(state.buenFindePoints).toBe(700);
    // O25: un save dentro del Jueves sin marca recibe los 20 FO iniciales una vez.
    expect(state.favorOficina).toBe(20);
    expect(state.initialFavorGranted).toBe(true);
    expect(state.thursdayHoursScored).toBe(0);
    expect(state.thursdayUpgradesScored).toBe(0);
    expect(state.emergencyCooldownUntil).toBe(0);
    // El evento desconocido se descarta y la duración se acota a los 240 ticks del evento.
    expect(state.activeThursdayEvents).toHaveLength(1);
    expect(state.activeThursdayEvents[0].name).toBe('Reunión Improvisada');
    expect(state.activeThursdayEvents[0].duration).toBe(240);
    // El evento en curso recupera los puntos de §2.4 al cargar.
    expect(state.activeThursdayEvents[0].points).toBe(120);
  });

  it('migra un save v3 (shape de #26) al shape v6 sin perder progreso', () => {
    const v3 = {
      saveVersion: 3,
      coffee: 750,
      totalCoffee: 120000,
      cps: 42,
      charisma: 12,
      coffeeStrength: 8,
      defeatedBosses: ['Damián Rebelde', 'Crisis de Arganaraz', 'Minion de Lucía', 'Sonrisa Inquebrantable'],
      thursdayModeUnlocked: true,
      thursdayTime: 50000,
      buenFindePoints: 900,
      fridayLevel: 2,
      fridayUnlocked: false,
      postGameCompleted: false,
      roguelikeRuns: 3,
      thursdayStats: {
        thursdaysSurvived: 4,
        totalThursdayTime: 7200,
        eventsEncountered: { 'Mail del Jefe': 2 },
        fridaysUnlocked: 2,
        bestPointsRecord: 2400
      },
      activeThursdayEvents: [{ name: 'Mail del Jefe', type: 'curse', duration: 1800, cooldownFactor: 2 }]
    };
    const state = deserializeState(JSON.stringify(v3));
    expect(state.saveVersion).toBe(SAVE_VERSION);
    expect(state.coffee).toBe(750);
    expect(state.totalCoffee).toBe(120000);
    expect(state.defeatedBosses).toHaveLength(4);
    expect(getCurrentAct(state)).toBe(5);
    expect(state.thursdayStats.bestPointsRecord).toBe(2400);
    expect(state.favorOficina).toBe(20);
    expect(state.initialFavorGranted).toBe(true);
    expect(state.thursdayHoursScored).toBe(0);
    expect(state.thursdayUpgradesScored).toBe(0);
    expect(state.emergencyCooldownUntil).toBe(0);
    // `duration: 1800` de un save viejo se acota a los 180 ticks de Mail del Jefe.
    expect(state.activeThursdayEvents[0].duration).toBe(180);
    expect(state.activeThursdayEvents[0].points).toBe(90);
    // v3 → v5: el estado de la run roguelike arranca con los defaults de §6.
    expect(state.roguelikeWins).toBe(0);
    expect(state.roguelikeDefeats).toBe(0);
    expect(state.roguelikeRetired).toBe(0);
    expect(state.roguelikeScore).toBe(0);
    expect(state.roguelikeResource).toBe(ROGUE_START_RESERVE);
    expect(state.roguelikeEventIndex).toBe(0);
    expect(state.roguelikeCooldownUntil).toBe(0);
    expect(state.nextRunMultiplier).toBe(1);
    expect(Number.isNaN(state.roguelikeResource)).toBe(false);
  });

  it('migra un save v4 (sin estado de run) al shape v6 sin NaN ni pérdida de progreso', () => {
    const v4 = {
      saveVersion: 4,
      coffee: 1234,
      totalCoffee: 47000,
      cps: 25,
      charisma: 3,
      coffeeStrength: 9,
      defeatedBosses: ['Damián Rebelde', 'Crisis de Arganaraz'],
      bosses: INITIAL_BOSSES,
      postGameCompleted: true,
      roguelikeRuns: 2,
      nextRunMultiplier: 1.2
    };
    const state = deserializeState(JSON.stringify(v4));
    expect(state.saveVersion).toBe(SAVE_VERSION);
    expect(state.coffee).toBe(1234);
    expect(state.totalCoffee).toBe(47000);
    expect(state.cps).toBe(25);
    expect(state.defeatedBosses).toHaveLength(2);
    expect(state.bosses).toHaveLength(INITIAL_BOSSES.length);
    expect(state.roguelikeWins).toBe(0);
    expect(state.roguelikeDefeats).toBe(0);
    expect(state.roguelikeRetired).toBe(0);
    expect(state.roguelikeScore).toBe(0);
    expect(state.roguelikeResource).toBe(ROGUE_START_RESERVE);
    expect(state.roguelikeEventIndex).toBe(0);
    expect(state.roguelikeCooldownUntil).toBe(0);
    expect(state.nextRunMultiplier).toBe(1);         // deprecado en 1.0 (§3.3)
    expect(state.roguelikeModeActive).toBe(false);
    expect(Number.isNaN(state.roguelikeResource)).toBe(false);
  });

  it('migra saves v2..v5 con playerHealth al máximo y lastSeen en null', () => {
    for (const version of [2, 3, 4, 5]) {
      const legacy = JSON.stringify({
        saveVersion: version,
        coffee: 500,
        totalCoffee: 4000,
        cps: 10,
        charisma: 5,
        coffeeStrength: 7,
        defeatedBosses: ['Damián Rebelde'],
        bosses: INITIAL_BOSSES
      });
      const state = deserializeState(legacy);
      expect(state.saveVersion).toBe(SAVE_VERSION);
      expect(state.playerHealth).toBe(100 + 5 * (5 + 7));
      expect(state.lastSeen).toBeNull();
    }
  });

  it('normaliza playerHealth (clamp 1..max) y lastSeen (null o entero ≥ 0)', () => {
    const state = createInitialState();
    state.charisma = 10;
    state.coffeeStrength = 10; // vida máxima 200
    state.playerHealth = 0;
    validateGameValues(state);
    expect(state.playerHealth).toBe(1);

    state.playerHealth = 999;
    validateGameValues(state);
    expect(state.playerHealth).toBe(200);

    state.playerHealth = NaN as unknown as number;
    validateGameValues(state);
    expect(state.playerHealth).toBe(200);

    state.lastSeen = -5 as unknown as number;
    validateGameValues(state);
    expect(state.lastSeen).toBeNull();

    state.lastSeen = 1234.9;
    validateGameValues(state);
    expect(state.lastSeen).toBe(1234);
  });

  it('migra los logros legacy de boss al cargar', () => {
    const legacy = JSON.stringify({
      saveVersion: 2,
      totalCoffee: 4000,
      defeatedBosses: ['Damián Rebelde'],
      achievements: ['Derrotaste a Damián Rebelde', 'Primeros 100 granos']
    });
    const state = deserializeState(legacy);
    expect(state.achievements).not.toContain('Derrotaste a Damián Rebelde');
    expect(state.achievements).toContain('Primeros 100 granos');
    expect(state.achievements).toContain('Primer Derrotado');
    expect(state.achievements.filter(entry => entry === 'Primer Derrotado').length).toBe(1);
  });

  it('seis bosses derrotados otorgan todas las claves de boss', () => {
    const state = createInitialState();
    state.defeatedBosses = INITIAL_BOSSES.map(boss => boss.name);
    validateGameValues(state);
    const bossKeys = ACHIEVEMENTS.filter(achievement => achievement.stat === 'defeatedBosses').map(achievement => achievement.key);
    expect(bossKeys.length).toBe(6);
    for (const key of bossKeys) {
      expect(state.achievements).toContain(key);
    }
    expect(state.achievements.filter(entry => entry.startsWith('Derrotaste a ')).length).toBe(0);
  });
});

describe('isUpgradeLockedByAct', () => {
  it('bloquea por acto cerrado salvo mejora de combate con jefe pendiente', () => {
    const state = createInitialState();
    const act = getCurrentAct(state);
    const { end } = getActRange(act);
    const cpsUpgrade = state.upgrades['upgrade6']; // +CPS puro
    const combatUpgrade = state.upgrades['upgrade3']; // +Fuerza

    state.totalCoffee = end;
    expect(isUpgradeLockedByAct(state, cpsUpgrade)).toBe(true);
    expect(isUpgradeLockedByAct(state, combatUpgrade)).toBe(false);

    state.defeatedBosses.push(state.bosses[0].name);
    const nextEnd = getActRange(getCurrentAct(state)).end;
    state.totalCoffee = nextEnd;
    expect(isUpgradeLockedByAct(state, cpsUpgrade)).toBe(true);
  });

  it('en post-game (Lucía derrotada) ninguna mejora queda bloqueada por acto', () => {
    const state = createInitialState();
    state.defeatedBosses = INITIAL_BOSSES.map(boss => boss.name);
    state.totalCoffee = 100000; // acto 6 cerrado por café, pero la campaña terminó
    for (const upgrade of Object.values(state.upgrades)) {
      expect(isUpgradeLockedByAct(state, upgrade)).toBe(false);
    }
  });
});

describe('Post-game: compras y +30 del Jueves', () => {
  function postGameThursday(): GameState {
    const state = createInitialState();
    state.defeatedBosses = INITIAL_BOSSES.map(boss => boss.name);
    state.totalCoffee = 100000;
    state.coffee = 1e9;
    state.thursdayModeUnlocked = true;
    state.thursdayTime = THURSDAY_START;
    return state;
  }

  it('compra mejoras y suma +30 por compra durante el Jueves', () => {
    const state = postGameThursday();
    const result = buyUpgrade(state, 'upgrade6');
    expect(result.ok).toBe(true);
    expect(state.upgrades.upgrade6.owned).toBe(1);
    expect(state.thursdayUpgradesScored).toBe(1);
    expect(state.buenFindePoints).toBe(THURSDAY_UPGRADE_POINTS);
  });

  it('respeta el tope de 10 compras puntuadas en post-game', () => {
    const state = postGameThursday();
    for (let purchase = 0; purchase < 12; purchase++) {
      expect(buyUpgrade(state, 'upgrade1').ok).toBe(true);
    }
    expect(state.thursdayUpgradesScored).toBe(THURSDAY_UPGRADE_POINTS_CAP);
    expect(state.buenFindePoints).toBe(THURSDAY_UPGRADE_POINTS_CAP * THURSDAY_UPGRADE_POINTS);
  });
});

describe('Iteración 1: post-jefe, jefe bloqueado y acto', () => {
  it('al vencer al jefe sugiere salir para curarse', () => {
    const state = createInitialState();
    state.totalCoffee = state.bosses[0].spawnAt;
    state.charisma = 500;
    state.coffeeStrength = 500;
    enterDungeon(state, 'salaReuniones');
    state.currentBoss = { ...state.bosses[0], health: 1 };
    const out = fightBoss(state, 100000);
    expect(out.messages.join('\n')).toContain('Salí con "salir" para curarte');
  });

  it('avisa vida baja tras el contraataque', () => {
    const state = createInitialState();
    state.totalCoffee = state.bosses[0].spawnAt;
    enterDungeon(state, 'salaReuniones');
    state.playerHealth = 20;
    state.currentBoss = { ...state.bosses[0] };
    const out = fightBoss(state, 100000);
    expect(out.messages.join('\n')).toContain('Vida baja');
  });

  it('jefe no disponible dice cuánto falta y bloquea el movimiento sobre la B', () => {
    const state = createInitialState();
    state.totalCoffee = 100;
    enterDungeon(state, 'salaReuniones');
    const before = { ...state.playerPos };
    const out = movePlayer(state, 0, -1);
    expect(out.messages.join('\n')).toContain('te faltan');
    expect(state.playerPos).toEqual(before);
    expect(state.dungeonMaps['salaReuniones'][1][2]).toBe('B');
  });

  it('en Acto 2 el progreso usa el spawnAt del jefe (8.100)', () => {
    const state = createInitialState();
    state.defeatedBosses.push('Damián Rebelde');
    state.totalCoffee = 4050;
    expect(getActProgress(state)).toBeCloseTo(0.5, 5);
  });
});

describe('Iteración 1 addendum: salida lejos del spawn', () => {
  it('la salida de salaReuniones no está pegada al spawn', () => {
    const state = createInitialState();
    state.totalCoffee = 3600;
    enterDungeon(state, 'salaReuniones');
    movePlayer(state, 1, 0);
    expect(state.inDungeon).toBe(true);
    movePlayer(state, 1, 0);
    expect(state.inDungeon).toBe(true);
    expect(exitDungeon(state).ok).toBe(true);
    expect(state.inDungeon).toBe(false);
  });
});

describe('Iteración 1 Design: curar al salir', () => {
  it('salir restaura la vida al máximo', () => {
    const state = createInitialState();
    state.totalCoffee = 3600;
    enterDungeon(state, 'salaReuniones');
    state.playerHealth = 10;
    movePlayer(state, 1, 0);
    movePlayer(state, 1, 0);
    const out = exitDungeon(state);
    expect(out.messages.join(' ')).toContain('Vida al máximo');
    expect(state.inDungeon).toBe(false);
    expect(state.playerHealth).toBe(getPlayerMaxHealth(state));
  });
});

describe('Iteración 1 Review: flag worked', () => {
  it('work marca worked', () => {
    const state = createInitialState();
    work(state, 100000);
    expect(state.worked).toBe(true);
  });

  it('migra saves sin worked desde totalCoffee o máquina', () => {
    const legacy = { ...createInitialState(), totalCoffee: 500 } as Record<string, unknown>;
    delete legacy['worked'];
    const restored = deserializeState(JSON.stringify(legacy));
    expect(restored.worked).toBe(true);
  });

  it('un estado nuevo sin café no cuenta Trabajar', () => {
    const fresh = deserializeState(JSON.stringify(createInitialState()));
    expect(fresh.worked).toBe(false);
  });
});

describe('Iteración 2: hitos de CPS', () => {
  it('aplica +1/+1/+2/+2 al cruzar 100/400/750/1.000', () => {
    const state = createInitialState();
    expect(checkCpsMilestones(state)).toEqual([]);

    state.totalCoffee = 100;
    expect(checkCpsMilestones(state)).toEqual(['🎁 Hito 100: +1 CPS.']);
    expect(state.cps).toBe(1);

    state.totalCoffee = 400;
    expect(checkCpsMilestones(state)).toEqual(['🎁 Hito 400: +1 CPS.']);
    expect(state.cps).toBe(2);

    state.totalCoffee = 750;
    expect(checkCpsMilestones(state)).toEqual(['🎁 Hito 750: +2 CPS.']);
    expect(state.cps).toBe(4);

    state.totalCoffee = 1000;
    expect(checkCpsMilestones(state)).toEqual(['🎁 Hito 1.000: +2 CPS.']);
    expect(state.cps).toBe(6);
  });

  it('no repite hitos al volver a chequear', () => {
    const state = createInitialState();
    state.totalCoffee = 1000;
    checkCpsMilestones(state);
    const cps = state.cps;
    expect(checkCpsMilestones(state)).toEqual([]);
    expect(state.cps).toBe(cps);
  });

  it('un save cargado por encima recibe todos los hitos una vez', () => {
    const state = createInitialState();
    state.totalCoffee = 1200;
    state.cps = 0;
    state.cpsMilestones = 0;
    expect(checkCpsMilestones(state)).toEqual([
      '🎁 Hito 100: +1 CPS.',
      '🎁 Hito 400: +1 CPS.',
      '🎁 Hito 750: +2 CPS.',
      '🎁 Hito 1.000: +2 CPS.'
    ]);
    expect(state.cps).toBe(6);
  });

  it('el CPS efectivo incluye los hitos', () => {
    const state = createInitialState();
    state.totalCoffee = 1000;
    checkCpsMilestones(state);
    expect(calculateEffectiveCPS(state)).toBeGreaterThanOrEqual(6);
  });
});

describe('Iteración 2 QA: save dentro de una mazmorra', () => {
  it('restaura inDungeon, posición y monstruo al cargar', () => {
    const state = createInitialState();
    state.totalCoffee = 3000;
    enterDungeon(state, 'salaReuniones');
    movePlayer(state, -1, 0);
    expect(state.currentMonster).not.toBeNull();

    const restored = deserializeState(serializeState(state));
    expect(restored.inDungeon).toBe(true);
    expect(restored.currentDungeonKey).toBe('salaReuniones');
    expect(restored.playerPos).toEqual(state.playerPos);
    expect(restored.currentMonster?.name).toBe(state.currentMonster?.name);
  });
});

describe('Iteración 2 Playtest: mapa con jefe bloqueado', () => {
  it('el mapa avisa que el jefe aún no aparece', () => {
    const state = createInitialState();
    state.totalCoffee = 0;
    enterDungeon(state, 'salaReuniones');
    expect(renderMap(state)).toContain('🔒 Damián Rebelde aparece a los 3.000');
  });
});

describe('Iteración 2 Playtest: save con ID viejo de Minion', () => {
  it('un save con "Minion de Lucía" sigue funcionando', () => {
    const state = createInitialState();
    state.defeatedBosses = ['Damián Rebelde', 'Crisis de Arganaraz', 'Minion de Lucía'];
    const restored = deserializeState(serializeState(state));
    expect(restored.defeatedBosses).toContain('Minion de Lucía');
    expect(isBossDefeated(restored, 'Minion de Lucía')).toBe(true);
  });
});

describe('Iteración 2 Design: salir solo en la E', () => {
  it('pisar la E no sale y lo indica', () => {
    const state = createInitialState();
    state.totalCoffee = 3000;
    enterDungeon(state, 'salaReuniones');
    movePlayer(state, 1, 0);
    const out = movePlayer(state, 1, 0);
    expect(state.inDungeon).toBe(true);
    expect(out.messages.join(' ')).toContain('Estás en la salida');
  });

  it('salir fuera de la E explica dónde está', () => {
    const state = createInitialState();
    state.totalCoffee = 3000;
    enterDungeon(state, 'salaReuniones');
    const out = exitDungeon(state);
    expect(out.ok).toBe(false);
    expect(out.messages.join(' ')).toContain('No estás en la salida');
  });
});

describe('Iteración 2 Design: salir reinicia el combate', () => {
  it('resetea boss y monstruos al salir', () => {
    const state = createInitialState();
    state.totalCoffee = 3000;
    state.charisma = 10;
    state.coffeeStrength = 10;
    enterDungeon(state, 'salaReuniones');
    movePlayer(state, -1, 0);
    state.currentMonster!.health = 10;
    state.dungeonMonsterHealth['salaReuniones:1:2'] = 10;
    state.bosses[0].health = 50;
    state.currentMonster = null;

    movePlayer(state, 1, 0);
    movePlayer(state, 1, 0);
    movePlayer(state, 1, 0);
    exitDungeon(state);

    expect(state.bosses[0].health).toBe(200);
    expect(state.dungeonMonsterHealth).toEqual({});
  });

  it('un monstruo derrotado no reaparece al salir y volver a entrar', () => {
    const state = createInitialState();
    state.totalCoffee = 3000;
    state.charisma = 100;
    state.coffeeStrength = 100;
    enterDungeon(state, 'salaReuniones');
    movePlayer(state, -1, 0);
    expect(state.currentMonster).not.toBeNull();
    const { x, y } = state.currentMonster!;
    state.currentMonster = { ...state.currentMonster!, health: 1 };
    fightMonster(state, 100000);
    expect(state.currentMonster).toBeNull();
    expect(state.dungeonMaps['salaReuniones'][y][x]).toBe('.');

    state.playerPos = { ...content.createDungeons()['salaReuniones'].exit };
    exitDungeon(state);
    enterDungeon(state, 'salaReuniones');

    // Solo se curan los enemigos vivos: el derrotado sigue sin estar.
    expect(state.dungeonMaps['salaReuniones'][y][x]).toBe('.');
    expect(state.dungeonMonsterHealth).toEqual({});
  });
});

describe('Balance: migración de boss spawnAt', () => {
  it('un save viejo con spawnAt 3600 carga con el gate actualizado', () => {
    const state = createInitialState();
    const raw = JSON.parse(serializeState(state));
    raw.bosses[0].spawnAt = 3600;
    const restored = deserializeState(JSON.stringify(raw));
    expect(restored.bosses[0].spawnAt).toBe(3000);
  });
});

describe('Iteración 2 Review: load en mazmorra', () => {
  it('no cura al cargar en medio de un combate', () => {
    const state = createInitialState();
    state.totalCoffee = 3000;
    state.charisma = 10;
    state.coffeeStrength = 10;
    enterDungeon(state, 'salaReuniones');
    state.playerHealth = 30;
    state.currentBoss = { ...state.bosses[0], health: 120 };
    state.bosses[0].health = 120;

    const restored = deserializeState(serializeState(state));
    expect(restored.inDungeon).toBe(true);
    expect(restored.playerHealth).toBe(30);
    expect(restored.bosses[0].health).toBe(120);
  });

  it('si la key de mazmorra no existe, sale y no rompe', () => {
    const state = createInitialState();
    state.inDungeon = true;
    state.currentDungeonKey = 'noExiste';
    const restored = deserializeState(serializeState(state));
    expect(restored.inDungeon).toBe(false);
    expect(restored.currentDungeonKey).toBeNull();
  });

  it('si el monstruo no está sobre una M, se limpia', () => {
    const state = createInitialState();
    state.totalCoffee = 3000;
    enterDungeon(state, 'salaReuniones');
    state.currentMonster = { name: 'X', health: 10, maxHealth: 10, reward: 0, x: 3, y: 3 };
    const restored = deserializeState(serializeState(state));
    expect(restored.currentMonster).toBeNull();
  });
});

describe('Balance: migración de spawnAt en saves viejos', () => {
  it('re-deriva spawnAt/maxHealth desde INITIAL_BOSSES y conserva la vida', () => {
    const legacy = createInitialState();
    legacy.bosses[0].spawnAt = 3600;
    legacy.bosses[4].spawnAt = 47100;
    legacy.bosses[5].spawnAt = 47500;
    legacy.bosses[0].health = 50;
    legacy.totalCoffee = 3000;

    const restored = deserializeState(serializeState(legacy));
    expect(restored.bosses[0].spawnAt).toBe(3000);
    expect(restored.bosses[4].spawnAt).toBe(42000);
    expect(restored.bosses[5].spawnAt).toBe(60000);
    expect(restored.bosses[0].health).toBe(50);
    expect(isBossAvailable(restored, restored.bosses[0])).toBe(true);
  });
});

describe('Iteración 2 Review: save sin displayName', () => {
  it('muestra Esbirro aunque el boss guardado no tenga displayName', () => {
    const legacy = createInitialState();
    legacy.bosses = legacy.bosses.map(boss => {
      const { displayName, ...rest } = boss;
      return rest as typeof boss;
    });
    const restored = deserializeState(serializeState(legacy));
    const minion = restored.bosses.find(boss => boss.name === 'Minion de Lucía');
    expect(minion?.displayName).toBe('Esbirro de Lucía');
    expect(bossDisplayName(minion!)).toBe('Esbirro de Lucía');
  });
});

describe('O3: save corrupto y validación de forma', () => {
  it('rechaza JSON inválido y valores que no son objeto', () => {
    expect(() => deserializeState('{no es json')).toThrow(InvalidSaveError);
    expect(() => deserializeState('[]')).toThrow(InvalidSaveError);
    expect(() => deserializeState('123')).toThrow(InvalidSaveError);
    expect(() => deserializeState('null')).toThrow(InvalidSaveError);
  });

  it('normaliza tipos raros sin crashear ni mezclar objetos', () => {
    const state = deserializeState(JSON.stringify({
      coffee: 'no-numero',
      totalCoffee: {},
      achievements: 'nope',
      defeatedBosses: {},
      bosses: 'bad',
      upgrades: [],
      thursdayStats: {},
      dungeonMaps: [],
      playerPos: { x: 'a', y: undefined }
    }));
    expect(state.coffee).toBe(0);
    expect(state.totalCoffee).toBe(0);
    expect(state.achievements).toEqual([]);
    expect(state.defeatedBosses).toEqual([]);
    expect(state.bosses).toHaveLength(INITIAL_BOSSES.length);
    expect(state.playerPos).toEqual({ x: 0, y: 0 });
    expect(state.thursdayStats.eventsEncountered).toEqual({});
  });
});

describe('O25: migración del FO inicial del Jueves', () => {
  it('otorga 20 FO una sola vez a un save legacy sin marca dentro del Jueves', () => {
    // v7 existió antes que el FO inicial: saveVersion no sirve como proxy.
    for (const version of [2, 6, 7]) {
      const legacy = JSON.stringify({
        saveVersion: version,
        totalCoffee: 100000,
        defeatedBosses: INITIAL_BOSSES.map(boss => boss.name),
        thursdayModeUnlocked: true,
        thursdayTime: 40000,
        favorOficina: 0
      });
      const first = deserializeState(legacy);
      expect(first.favorOficina).toBe(INITIAL_FAVOR_OFICINA);
      expect(first.initialFavorGranted).toBe(true);

      const second = deserializeState(serializeState(first));
      expect(second.favorOficina).toBe(INITIAL_FAVOR_OFICINA);
      expect(second.initialFavorGranted).toBe(true);
    }
  });

  it('no re-otorga si la marca ya existe aunque el FO esté en 0', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 40000;
    state.favorOficina = 0;
    state.initialFavorGranted = true;
    validateGameValues(state);
    expect(state.favorOficina).toBe(0);
  });

  it('el primer jueves nuevo otorga 20 FO y deja la marca', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    toggleThursday(state);
    expect(state.favorOficina).toBe(INITIAL_FAVOR_OFICINA);
    expect(state.initialFavorGranted).toBe(true);
  });
});

describe('O26: migración de spawnAt legacy', () => {
  it('un save con totalCoffee 2.400-2.999 recupera al jefe del Acto 1', () => {
    const legacy = JSON.stringify({
      saveVersion: 7,
      totalCoffee: 2500,
      defeatedBosses: [],
      bosses: INITIAL_BOSSES
    });
    const state = deserializeState(legacy);
    expect(state.bosses[0].spawnAt).toBe(2400);
    expect(isBossAvailable(state, state.bosses[0])).toBe(true);
    expect(getPendingBoss(state)?.name).toBe('Damián Rebelde');
  });

  it('el spawnAt migrado sobrevive a guardar y cargar (round-trip)', () => {
    const legacy = JSON.stringify({
      saveVersion: 7,
      totalCoffee: 2500,
      defeatedBosses: [],
      bosses: INITIAL_BOSSES
    });
    const migrated = deserializeState(legacy);
    expect(migrated.bosses[0].spawnAt).toBe(2400);

    const restored = deserializeState(serializeState(migrated));
    expect(restored.saveVersion).toBe(SAVE_VERSION);
    expect(restored.bosses[0].spawnAt).toBe(2400);
    expect(getPendingBoss(restored)?.name).toBe('Damián Rebelde');
  });

  it('un save v8 en la banda 2.400-2.999 conserva el gate de 3.000', () => {
    const current = JSON.stringify({
      saveVersion: SAVE_VERSION,
      totalCoffee: 2500,
      defeatedBosses: [],
      bosses: INITIAL_BOSSES
    });
    const state = deserializeState(current);
    expect(state.bosses[0].spawnAt).toBe(3000);
    expect(getPendingBoss(state)).toBeUndefined();
  });

  it('por debajo del umbral legacy el jefe sigue esperando a 3.000', () => {
    const legacy = JSON.stringify({
      saveVersion: 7,
      totalCoffee: 2000,
      defeatedBosses: [],
      bosses: INITIAL_BOSSES
    });
    const state = deserializeState(legacy);
    expect(state.bosses[0].spawnAt).toBe(3000);
    expect(getPendingBoss(state)).toBeUndefined();
  });
});

describe('O27: robustez de valores persistidos', () => {
  it('lastSeen 0 se trata como inválido', () => {
    const state = createInitialState();
    state.lastSeen = 0;
    validateGameValues(state);
    expect(state.lastSeen).toBeNull();
  });

  it('defeatedBosses se sanitiza a jefes conocidos y en orden', () => {
    const state = createInitialState();
    state.defeatedBosses = ['Damián Rebelde', 'Jefe Inventado'];
    validateGameValues(state);
    expect(state.defeatedBosses).toEqual(['Damián Rebelde']);

    const outOfOrder = createInitialState();
    outOfOrder.defeatedBosses = ['Crisis de Arganaraz'];
    validateGameValues(outOfOrder);
    expect(outOfOrder.defeatedBosses).toEqual([]);
    expect(getCurrentAct(outOfOrder)).toBe(1);
  });

  it('clampa números extremos para que no queden Infinity → null al guardar', () => {
    const state = createInitialState();
    state.coffee = Number.POSITIVE_INFINITY;
    state.totalCoffee = 1e300;
    state.cps = Number.NEGATIVE_INFINITY as unknown as number;
    validateGameValues(state);
    expect(state.coffee).toBe(MAX_SAFE_GAME_VALUE);
    expect(state.totalCoffee).toBe(MAX_SAFE_GAME_VALUE);
    expect(state.cps).toBe(0);
    const roundTrip = JSON.parse(serializeState(state));
    expect(Number.isFinite(roundTrip.coffee)).toBe(true);
    expect(Number.isFinite(roundTrip.totalCoffee)).toBe(true);
  });

  it('normaliza thursdayStats incompletos sin romper eventos', () => {
    const state = createInitialState();
    state.thursdayStats = { thursdaysSurvived: 1 } as unknown as typeof state.thursdayStats;
    validateGameValues(state);
    expect(state.thursdayStats.eventsEncountered).toEqual({});
    expect(state.thursdayStats.fridaysUnlocked).toBe(0);
  });
});
