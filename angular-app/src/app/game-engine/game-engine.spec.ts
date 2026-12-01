import { describe, it, expect } from 'vitest';
import {
  buyUpgrade,
  checkAchievements,
  checkThursdayUnlock,
  completeRoguelikeRun,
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
  movePlayer,
  processRoguelikeEvent,
  sendMail,
  serializeState,
  tickThursday,
  toggleThursday,
  triggerThursdayEvent,
  useBlessing,
  validateGameValues,
  work
} from './game-engine';
import { ACHIEVEMENTS, DIALOGUES, INITIAL_BOSSES, THURSDAY_TICK_SECONDS } from './content';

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
  it('un tick incrementa el reloj exactamente una vez', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    tickThursday(state, () => 1);
    expect(state.thursdayTime).toBe(32400 + THURSDAY_TICK_SECONDS);
    expect(state.thursdayStats.totalThursdayTime).toBe(THURSDAY_TICK_SECONDS);
  });

  it('un jueves completo dura 1800 ticks (30 min reales)', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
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
    // 09:00→24:00 = 54.000 s de juego, y 1800 ticks × 1 s real = 1800 s = 30 min.
    expect(32400 + ticks * THURSDAY_TICK_SECONDS).toBe(86400);
    expect(ticks / 60).toBe(30);
  });

  it('el reloj se pausa durante el Buen Finde', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 40000;
    state.fridayUnlocked = true;
    state.activeThursdayEvents = [{ name: 'Hora Feliz', type: 'blessing', duration: 120, factor: 2 }];
    const messages = tickThursday(state, () => 1);
    expect(messages).toEqual([]);
    expect(state.thursdayTime).toBe(40000);
    expect(state.activeThursdayEvents[0].duration).toBe(120);
  });

  it('los eventos descuentan un segundo real por tick', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.activeThursdayEvents = [{ name: 'Hora Feliz', type: 'blessing', duration: 3600, factor: 2 }];
    tickThursday(state, () => 1);
    expect(state.activeThursdayEvents[0].duration).toBe(3599);
  });

  it('una maldición de 240 s dura 240 ticks y expira dentro del jueves', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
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
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    triggerThursdayEvent(state, () => 0); // duration 240
    for (let i = 0; i < 10; i++) tickThursday(state, () => 1);
    expect(state.activeThursdayEvents[0].duration).toBe(230);
  });

  it('un jueves completo tiene exactamente 30 chequeos de evento', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;

    let ticks = 0;
    while (state.thursdayStats.thursdaysSurvived === 0 && ticks <= 2000) {
      tickThursday(state, () => 0); // 0 < 0.4: siempre entra al chequeo y siempre sortea un evento
      ticks += 1;
    }

    const eventsTriggered = Object.values(state.thursdayStats.eventsEncountered)
      .reduce((total, count) => total + count, 0);
    expect(ticks).toBe(1800);
    expect(eventsTriggered).toBe(30);
  });

  it('no re-desbloquea el viernes dentro del mismo ciclo', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 86399;
    state.buenFindePoints = getRequiredFridayPoints(state) + 100;
    tickThursday(state, () => 1);
    expect(state.fridayLevel).toBe(1);
    expect(state.thursdayTime).toBe(32400);
    tickThursday(state, () => 1);
    tickThursday(state, () => 1);
    expect(state.fridayLevel).toBe(1);
  });

  it('los eventos del jueves se re-aplican al cargar', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.activeThursdayEvents = [{ name: 'Café Agotado', type: 'curse', duration: 100, factor: 0.3 }];
    expect(getCpsMultiplier(state)).toBeCloseTo(0.3, 5);
    const restored = deserializeState(serializeState(state));
    expect(getCpsMultiplier(restored)).toBeCloseTo(0.3, 5);
  });

  it('el mail del jefe duplica el cooldown de mail', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.activeThursdayEvents = [{ name: 'Mail del Jefe', type: 'curse', duration: 100, cooldownFactor: 2 }];
    const restored = deserializeState(serializeState(state));
    expect(restored.activeThursdayEvents[0].cooldownFactor).toBe(2);
  });

  it('otorga puntos según la tabla por acción', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.activeThursdayEvents = [];
    state.buenFindePoints = 0;
    triggerThursdayEvent(state, () => 0); // primer evento: maldición → +50
    expect(state.buenFindePoints).toBe(50);
  });

  it('completeThursday desbloquea viernes sólo una vez', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.buenFindePoints = getRequiredFridayPoints(state) + 1;
    const messages = completeThursday(state);
    expect(messages.join(' ')).toContain('BUEN FINDE');
    expect(state.fridayLevel).toBe(1);
    expect(state.thursdayTime).toBe(32400);
  });
});

describe('Panel del jueves', () => {
  it('reporta reloj, tiempo restante, puntos y próximo hito', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.buenFindePoints = 250;
    const report = getThursdayReport(state, 0);
    expect(report[0]).toBe('⏰ FELIZ JUEVES — 09:00 (faltan 15h 00m)');
    expect(report[1]).toBe('Buen Finde: 250/1000 puntos | Nivel 0');
    expect(report).toContain('Eventos activos:');
    expect(report).toContain('Ninguno. Aprovechá para producir.');
    expect(report[report.length - 1]).toBe('Próximo hito: nivel 1 con 1000 puntos.');
  });

  it('muestra los eventos activos con su duración restante', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.activeThursdayEvents = [
      { name: 'Reunión Improvisada', type: 'curse', duration: 1800, factor: 0.5 },
      { name: 'Mail del Jefe', type: 'curse', duration: 900, cooldownFactor: 2 }
    ];
    const report = getThursdayReport(state, 0).join('\n');
    expect(report).toContain('• Reunión Improvisada (×0,5 CPS) — quedan 30 min 0 s');
    expect(report).toContain('• Mail del Jefe (×2 cooldown de correo) — quedan 15 min 0 s');
  });

  it('informa el Finde activo y su tiempo restante', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.fridayUnlocked = true;
    state.fridayLevel = 1;
    state.fridayEndTime = 600000; // 10 minutos desde now = 0
    const report = getThursdayReport(state, 0).join('\n');
    expect(report).toContain('🍹 BUEN FINDE ACTIVO — CPS ×3 | quedan 10:00');
    expect(report).toContain('El nivel 1 se conserva.');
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

describe('Roguelike (Fase 3)', () => {
  it('bloquea la entrada sin completar el post-game', () => {
    const state = createInitialState();
    expect(enterRoguelikeMode(state).ok).toBe(false);
  });

  it('aplica bonus persistentes al entrar', () => {
    const state = createInitialState();
    state.postGameCompleted = true;
    const result = enterRoguelikeMode(state);
    expect(result.ok).toBe(true);
    expect(state.roguelikeRuns).toBe(1);
    expect(state.persistentBonuses.cps).toBeCloseTo(1.1, 5);
    expect(getCpsMultiplier(state)).toBeCloseTo(1.1, 5);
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

  it('bendición y café de emergencia consumen puntos', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.buenFindePoints = 500;
    expect(useBlessing(state).ok).toBe(true);
    expect(state.buenFindePoints).toBe(400);
    expect(emergencyCoffee(state).ok).toBe(true);
    expect(state.buenFindePoints).toBe(350);
  });

  it('eventos roguelike de riesgo y seguro', () => {
    const state = createInitialState();
    state.postGameCompleted = true;
    state.roguelikeModeActive = true;
    state.coffee = 1000;
    expect(processRoguelikeEvent(state, true).ok).toBe(true);
    expect(state.coffee).toBe(750);
    expect(processRoguelikeEvent(state, false).ok).toBe(true);
    expect(completeRoguelikeRun(state).ok).toBe(true);
    expect(state.roguelikeModeActive).toBe(false);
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
    expect(state.saveVersion).toBe(3);
    expect(state.coffee).toBe(500);
    expect(state.totalCoffee).toBe(4000);
    expect(getCurrentAct(state)).toBe(2);
    expect(state.dungeonMonsterHealth).toEqual({});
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
