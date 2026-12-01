import { describe, it, expect } from 'vitest';
import {
  buyUpgrade,
  calculateEffectiveCPS,
  checkAchievements,
  checkThursdayUnlock,
  completeThursday,
  createInitialState,
  deserializeState,
  donate,
  emergencyCoffee,
  endFriday,
  enterDungeon,
  enterRoguelikeMode,
  exitDungeon,
  fightBoss,
  fightMonster,
  getActProgress,
  getCpsMultiplier,
  getCurrentAct,
  getLatestDialogueIndex,
  getRequiredFridayPoints,
  getThursdayClock,
  getThursdayReport,
  getUpgradeCost,
  isBossAvailable,
  isDungeonUnlocked,
  isThursdayActive,
  movePlayer,
  processRoguelikeEvent,
  retireRoguelikeRun,
  sendMail,
  serializeState,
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
  DIALOGUES,
  EMERGENCY_COOLDOWN_MS,
  EMERGENCY_COST_FO,
  FO_MAX,
  FO_PER_CURSE,
  FO_PER_FRIDAY,
  FO_PER_THURSDAY,
  INITIAL_BOSSES,
  POST_GAME_COMPLETION_FRIDAY_LEVEL,
  ROGUE_BONUS_CAP,
  ROGUE_DEFEAT_COOLDOWN_MS,
  ROGUE_EVENT_DEFS,
  ROGUE_EVENTS,
  ROGUE_HIGH_SCORE,
  ROGUE_RETIRE_COOLDOWN_MS,
  ROGUE_START_RESERVE,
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

  it('el progreso del acto se calcula sobre el rango del acto actual', () => {
    const state = createInitialState();
    state.totalCoffee = 2000;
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
    state.totalCoffee = 4000;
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
    expect(closing.join('\n')).toContain('Cerraste el jueves con 5460 puntos (umbral 1000). Nivel 1 de Finde.');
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

  it('§2.6 test 6: FO 160 sin clamp, bendición única y emergencia con 300 s', () => {
    const state = activeThursday();
    for (let curse = 0; curse < 12; curse++) {
      seedEvent(state, 'Café Agotado', 1);
      tickThursday(state, () => 1);
    }
    expect(state.favorOficina).toBe(12 * FO_PER_CURSE);

    state.buenFindePoints = 4200;
    closeThursday(state);
    // 120 de maldiciones + 15 del cierre + 25 del Finde = 160 < 200.
    expect(state.favorOficina).toBe(12 * FO_PER_CURSE + FO_PER_THURSDAY + FO_PER_FRIDAY);
    expect(state.favorOficina).toBe(160);
    expect(state.favorOficina).toBeLessThan(FO_MAX);

    state.fridayUnlocked = false;
    state.thursdayTime = THURSDAY_START;
    expect(useBlessing(state).ok).toBe(true);
    expect(state.favorOficina).toBe(160 - BLESSING_COST_FO);
    const secondBlessing = useBlessing(state);
    expect(secondBlessing.ok).toBe(false);
    expect(secondBlessing.messages).toEqual(['🙏 Ya hay una bendición activa. Esperá a que termine.']);
    expect(state.favorOficina).toBe(160 - BLESSING_COST_FO);

    state.favorOficina = FO_MAX;
    const now = 5000000;
    expect(emergencyCoffee(state, now).ok).toBe(true);
    expect(state.emergencyCooldownUntil).toBe(now + EMERGENCY_COOLDOWN_MS);
    const cooling = emergencyCoffee(state, now + 60000);
    expect(cooling.ok).toBe(false);
    expect(cooling.messages).toEqual(['⏳ El café de emergencia está en enfriamiento: 240s.']);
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
    expect(messages.join('\n')).toContain('Nivel 2 conservado');
  });

  it('el café de emergencia no suma a totalCoffee', () => {
    const state = activeThursday();
    state.favorOficina = EMERGENCY_COST_FO;
    state.cps = 5;
    expect(emergencyCoffee(state, 1000).ok).toBe(true);
    expect(state.coffee).toBe(100 + 5 * 60);
    expect(state.totalCoffee).toBe(0);
    expect(state.favorOficina).toBe(0);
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
    expect(report[0]).toBe('⏰ FELIZ JUEVES — 09:00 (faltan 15h 00m)');
    expect(report[1]).toBe('Buen Finde: 250/1000 puntos | Nivel 0');
    expect(report[2]).toBe('Favor de Oficina: 45/200');
    expect(report).toContain('Eventos activos:');
    expect(report).toContain('Ninguno. Aprovechá para producir.');
    expect(report[report.length - 1]).toBe('Próximo hito: nivel 1 con 1000 puntos.');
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
    expect(report).toContain('• Reunión Improvisada (×0,5 CPS) — quedan 4 min 0 s');
    expect(report).toContain('• Mail del Jefe (×2 cooldown de correo) — quedan 3 min 0 s');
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
      'Favor de Oficina: 45/200 | Nivel 1 de Finde',
      'Al terminar volvés al jueves a las 09:00 con 0 puntos. El nivel 1 se conserva.'
    ]);
    expect(report.join('\n')).not.toContain('Eventos activos:');
    expect(report.join('\n')).not.toContain('/120');
  });

  it('usa el hito de nivel máximo después del nivel 5', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.fridayLevel = 5;
    const report = getThursdayReport(state, 0);
    expect(report[report.length - 1]).toBe('Nivel máximo (5). Cada jueves extra es un Finde de exhibición.');
  });

  it('explica cómo se desbloquea cuando todavía está bloqueado', () => {
    const state = createInitialState();
    const report = getThursdayReport(state, 0);
    expect(report[0]).toBe('⏰ El Feliz Jueves se abre al derrotar a los 6 jefes y llegar a 100.000 de café total.');
    expect(report[1]).toBe('Te faltan 6 jefes y 100000 café.');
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

  it('bloquea la entrada sin completar el post-game', () => {
    const state = createInitialState();
    const result = enterRoguelikeMode(state, 0);
    expect(result.ok).toBe(false);
    expect(result.messages).toEqual(['🎮 El roguelike se abre al completar el Feliz Jueves (nivel 5 de Finde).']);
    expect(state.roguelikeModeActive).toBe(false);
  });

  it('camino seguro completo: victoria con Reserva 20 y +2% CPS', () => {
    const state = createInitialState();
    state.postGameCompleted = true;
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
    state.postGameCompleted = true;
    enterRoguelikeMode(state, 0);
    const messages = playRun(state, false, () => 0);
    expect(messages.join('\n')).toContain('🏁 PARTIDA GANADA: sobreviviste los 5 eventos con 20 de Reserva y 55 puntos.');
    expect(messages.join('\n')).toContain('Bonus permanente: +2% CPS. Bonus acumulado: +2%.');
  });

  it('el bonus de victoria se aplica en calculateEffectiveCPS', () => {
    const state = createInitialState();
    state.postGameCompleted = true;
    state.cps = 100;
    enterRoguelikeMode(state, 0);
    playRun(state, false, () => 0);
    expect(calculateEffectiveCPS(state, 0)).toBeCloseTo(102, 6);
  });

  it('derrota en los eventos 1-2-3-4: corta la run, no paga bonus y marca cooldown de 5 min', () => {
    const state = createInitialState();
    state.postGameCompleted = true;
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
    expect(messages.join('\n')).toContain('💀 PARTIDA PERDIDA en "Oportunidad de Boost": la Reserva llegó a 0.');
    expect(messages.join('\n')).not.toContain('PARTIDA GANADA');
    expect(state.roguelikeCooldownUntil).toBe(1000 + ROGUE_DEFEAT_COOLDOWN_MS);
    expect(processRoguelikeEvent(state, true, () => 0.99, 1000).ok).toBe(false);
  });

  it('el retiro no paga bonus y deja cooldown de 10 min (anti-farm)', () => {
    const state = createInitialState();
    state.postGameCompleted = true;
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
    expect(blocked.messages).toEqual(['⏳ La próxima partida está disponible en 600s.']);

    expect(enterRoguelikeMode(state, now + ROGUE_RETIRE_COOLDOWN_MS).ok).toBe(true);
  });

  it('rechaza entrar con una run activa', () => {
    const state = createInitialState();
    state.postGameCompleted = true;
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
    state.postGameCompleted = true;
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
    state.postGameCompleted = true;
    for (let run = 0; run < 25; run++) {
      enterRoguelikeMode(state, run * 1000);
      playRun(state, false, () => 0);
    }
    expect(state.roguelikeWins).toBe(25);
    expect(state.persistentBonuses.cps).toBeCloseTo(1 + ROGUE_BONUS_CAP, 10);
    expect(state.persistentBonuses.cps).toBeLessThanOrEqual(1.4);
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
    state.postGameCompleted = true;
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
    expect(state.currentMonster).toBeNull();
    expect(fightMonster(state, 100000).ok).toBe(false);
    expect(state.coffee).toBe(0); // no golpeó a distancia
  });

  it('el daño al boss y al monstruo persiste al salir y reentrar', () => {
    const state = createInitialState();
    state.charisma = 100;
    state.coffeeStrength = 100;
    state.totalCoffee = 1000;
    enterDungeon(state, 'salaReuniones');

    movePlayer(state, 0, -1); // boss en (2,1)
    expect(state.currentBoss).not.toBeNull();
    fightBoss(state, 100000);
    expect(state.bosses[0].health).toBe(100);

    movePlayer(state, 0, 1);
    movePlayer(state, -1, 0); // monstruo en (1,2)
    fightMonster(state, 200000);
    expect(state.currentMonster?.health).toBe(40);

    exitDungeon(state);
    enterDungeon(state, 'salaReuniones');

    const bossEncounter = movePlayer(state, 0, -1);
    expect(state.currentBoss?.health).toBe(100);
    expect(bossEncounter.messages.join(' ')).toContain('conserva 100/200 HP');

    movePlayer(state, 0, 1);
    movePlayer(state, -1, 0);
    expect(state.currentMonster?.health).toBe(40);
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
    enterDungeon(state, 'salaReuniones');
    state.currentBoss = { ...state.bosses[0] };
    fightBoss(state, 100000);
    const damaged = state.bosses[0].health;
    expect(damaged).toBe(100);

    const restored = deserializeState(serializeState(state));
    expect(restored.bosses[0].health).toBe(damaged);
    expect(restored.currentBoss).toBeNull();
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

  it('migra un save v2 del jueves al shape v4 sin perder progreso', () => {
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
    expect(state.favorOficina).toBe(0);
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

  it('migra un save v3 (shape de #26) al shape v4 sin perder progreso', () => {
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
    expect(state.favorOficina).toBe(0);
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

  it('migra un save v4 (sin estado de run) al shape v5 sin NaN ni pérdida de progreso', () => {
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
