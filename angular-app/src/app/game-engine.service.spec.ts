import { TestBed } from '@angular/core/testing';
import { GameEngineService } from './game-engine/game-engine.service';
import { GameStateService } from './game-state.service';
import { SaveLoadService } from './save-load.service';
import { DEV_SECRET, DIALOGUES, INITIAL_BOSSES } from './game-engine/content';
import { createInitialState, serializeState } from './game-engine/game-engine';

describe('GameEngineService', () => {
  let service: GameEngineService;
  let stateService: GameStateService;

  beforeEach(() => {
    globalThis.localStorage?.clear();
    TestBed.configureTestingModule({
      providers: [GameEngineService]
    });
    service = TestBed.inject(GameEngineService);
    stateService = TestBed.inject(GameStateService);
  });

  it('should create the service', () => {
    expect(service).toBeTruthy();
  });

  it('should buy an upgrade through a command', () => {
    stateService.setState({ ...service.state, coffee: 100, totalCoffee: 100 });

    service.execute('buy machine');

    expect(service.state.upgrades.upgrade1.owned).toBe(1);
    expect(service.state.coffee).toBeLessThan(100);
  });

  it('should report command output in the log', () => {
    service.pushLog(['> status']);
    service.execute('status');
    expect(service.log().some(line => line.includes('Café'))).toBe(true);
  });

  it('should export and import state successfully', () => {
    stateService.setState({ ...service.state, coffee: 150, totalCoffee: 150 });
    const exported = service.exportState();

    service.reset();
    expect(service.state.coffee).toBe(0);

    expect(service.importState(exported)).toBe(true);
    expect(service.state.coffee).toBe(150);
  });

  it('should activate dev mode with the secret command', () => {
    service.execute(DEV_SECRET);
    expect(service.devMode()).toBe(true);
  });

  it('should produce coffee on tick', () => {
    stateService.setState({ ...service.state, cps: 10 });
    service.tick();
    expect(service.state.coffee).toBeCloseTo(10);
  });

  it('should reset to a clean state', () => {
    stateService.setState({ ...service.state, coffee: 500, totalCoffee: 500 });
    service.reset();
    expect(service.state.coffee).toBe(0);
    expect(service.state.totalCoffee).toBe(0);
  });

  it('narrates a new dialogue when crossing its threshold', () => {
    stateService.setState({ ...service.state, totalCoffee: 60, currentDialogueIndex: 0 });

    service.tick();

    expect(service.log().some(line => line.includes('Nueva historia'))).toBe(true);
    // El guion completo se muestra, no sólo el título.
    expect(service.log()).toContain(DIALOGUES[1].message);
  });

  it('does not narrate a dialogue that was already unlocked', () => {
    stateService.setState({ ...service.state, totalCoffee: 60, currentDialogueIndex: 1 });

    service.tick();

    expect(service.log().some(line => line.includes('Nueva historia'))).toBe(false);
  });

  it('narrates an act change once per transition', () => {
    stateService.setState({ ...service.state, defeatedBosses: ['Damián Rebelde'], totalCoffee: 5000 });

    service.tick();
    service.tick();

    const actLines = service.log().filter(line => line.startsWith('🎬'));
    expect(actLines.length).toBe(1);
    expect(actLines[0]).toContain('Acto 2');
  });

  it('does not add narration lines on idle ticks', () => {
    service.tick();
    const afterFirst = service.log().length;

    service.tick();
    service.tick();

    expect(service.log().length).toBe(afterFirst);
  });

  it('no imprime el objetivo en el scrollback al arrancar', () => {
    expect(service.log().some(line => line.includes('Primer objetivo'))).toBe(false);
    expect(service.log().some(line => line.includes('🥅'))).toBe(false);
    expect(service.log()).toContain('Para arrancar, escribí "work" y ganá 20 café.');
  });

  it('reset confirm imprime un solo mensaje de reset', () => {
    service.execute('reset confirm');
    expect(service.log().filter(line => line === '🧹 Juego reiniciado.')).toHaveLength(1);
    service.stop();
  });

  it('guarda lastSeen al cerrar la pestaña y limpia el listener en stop', () => {
    localStorage.clear();
    service.start();
    window.dispatchEvent(new Event('beforeunload'));
    expect(localStorage.getItem('coffee-world-state')).not.toBeNull();

    service.stop();
    localStorage.clear();
    window.dispatchEvent(new Event('beforeunload'));
    expect(localStorage.getItem('coffee-world-state')).toBeNull();
  });
});

describe('GameEngineService — onboarding (§4.6)', () => {
  function injectEngine(): GameEngineService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    return TestBed.inject(GameEngineService);
  }

  it('partida nueva: apertura accionable sin objetivo en el scrollback', () => {
    localStorage.clear();
    const service = injectEngine();

    expect(service.log()).toEqual([
      "Bienvenido a Ancleto's Coffee World.",
      'Sos el nuevo barista del imperio y el café no se hace solo.',
      'Para arrancar, escribí "work" y ganá 20 café.',
      'Con 10 café comprás la Máquina Verde: escribí "buy machine" y el café se junta solo.',
      'Escribí "help" (o "ayuda") cuando quieras ver todos los comandos.'
    ]);
  });

  it('partida existente: bienvenida corta sin repetir "Bienvenido…" ni el objetivo', () => {
    localStorage.clear();
    const saved = createInitialState();
    saved.coffee = 1234;
    saved.cps = 10;
    saved.defeatedBosses = ['Damián Rebelde'];
    saved.totalCoffee = 4000;
    saved.cpsMilestones = 4;
    localStorage.setItem('coffee-world-state', serializeState(saved));

    const service = injectEngine();

    expect(service.log()).toEqual([
      '💾 Autoguardado recargado. Café: 1234 · CPS: 10 · Acto 2: Crisis.',
      'Escribí "estado" para el detalle o "ayuda" para los comandos.'
    ]);
    localStorage.clear();
  });

  it('el banner de load muestra el save cargado y no el estado previo', () => {
    localStorage.clear();
    const saved = createInitialState();
    saved.coffee = 777;
    saved.cps = 5;
    saved.defeatedBosses = ['Damián Rebelde'];
    saved.totalCoffee = 5000;
    localStorage.setItem('coffee-world-state', serializeState(saved));

    const service = injectEngine();
    service.log.set([]);
    const stateService = TestBed.inject(GameStateService);
    stateService.setState({ ...service.state, coffee: 1, cps: 0 });

    const messages = service.execute('load').join(' ');

    expect(messages).toContain('Café: 777');
    expect(messages).toContain('Acto 2: Crisis');
    expect(messages).not.toContain('Café: 1 ');
    localStorage.clear();
  });
});

describe('GameEngineService — progreso offline (§9.2)', () => {
  it('acredita la producción ausente al arrancar y persiste lastSeen', () => {
    localStorage.clear();
    const saved = createInitialState();
    saved.cps = 10;
    saved.persistentBonuses.cps = 1.2;
    const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
    saved.lastSeen = twoHoursAgo;
    localStorage.setItem('coffee-world-state', serializeState(saved));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const service = TestBed.inject(GameEngineService);

    // O2: 50% del CPS y tope por el próximo jefe (3.000 para Damián).
    expect(service.state.coffee).toBe(3000);
    expect(service.state.totalCoffee).toBe(3000);
    expect(service.state.thursdayTime).toBe(0);
    expect(service.log().join('\n')).toContain('Producción offline');
    expect(service.log().join('\n')).toContain('50% del CPS');
    expect(service.state.lastSeen).toBeGreaterThan(twoHoursAgo);

    localStorage.clear();
  });
});

describe('GameEngineService — estado inmediato', () => {
  it('refleja el comando en la señal sin esperar al tick', () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    const before = engine.state.lastWorkTime;
    engine.execute('work');
    expect(engine.state.lastWorkTime).toBeGreaterThan(before);
    engine.stop();
  });
});

describe('GameEngineService — hitos de CPS al cargar', () => {
  it('un save por encima de 1.000 recibe los hitos al entrar', () => {
    localStorage.clear();
    const saved = createInitialState();
    saved.totalCoffee = 1200;
    saved.cps = 0;
    saved.cpsMilestones = 0;
    saved.lastSeen = Date.now();
    localStorage.setItem('coffee-world-state', serializeState(saved));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    expect(engine.state.cps).toBe(6);
    engine.stop();
  });
});

describe('GameEngineService — tip de preparación', () => {
  it('lo imprime cuando el jefe queda disponible', () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    engine.state.totalCoffee = 3000;
    engine.tick(100000);
    expect(engine.log().join('\n')).toContain('Tip: subí Carisma/Fuerza');
    engine.stop();
  });
});

describe('GameEngineService — tip en save cargado', () => {
  it('anuncia el tip si el save ya tiene el jefe pendiente', () => {
    localStorage.clear();
    const saved = createInitialState();
    saved.totalCoffee = 3000;
    saved.cpsMilestones = 4;
    saved.lastSeen = Date.now();
    localStorage.setItem('coffee-world-state', serializeState(saved));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    engine.tick(100000);
    expect(engine.log().join('\n')).toContain('Tip: subí Carisma/Fuerza');
    engine.stop();
  });
});

describe('GameEngineService — toast de hitos', () => {
  it('emite el hito al tick con separador de miles', () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    engine.state.totalCoffee = 1000;
    engine.tick(100000);
    expect(engine.milestone()).toBe('🎁 Hito 1.000: +2 CPS.');
    // El mismo texto (con separador) va al log y al toast.
    expect(engine.log()).toContain('🎁 Hito 1.000: +2 CPS.');
    engine.stop();
  });
});

describe('GameEngineService — varios diálogos en un tick', () => {
  const freshEngine = (): GameEngineService => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    return TestBed.inject(GameEngineService);
  };

  it('Fondos se anuncia desde 41.900, antes del aviso de la Niebla en 42.000', () => {
    const engine = freshEngine();
    engine.state.totalCoffee = 41900;
    engine.state.defeatedBosses = INITIAL_BOSSES.slice(0, 4).map(boss => boss.name);
    engine.tick(100000);
    const log = engine.log().join('\n');
    expect(log).toContain('Fondos para la Victoria');
    expect(log).not.toContain('Boss del Acto 5: Niebla Azul');
    engine.stop();
  });

  it('al cruzar 42.000 anuncia ambos diálogos, no sólo el último', () => {
    const engine = freshEngine();
    engine.state.totalCoffee = 42000;
    engine.state.defeatedBosses = INITIAL_BOSSES.slice(0, 4).map(boss => boss.name);
    engine.tick(100000);
    const log = engine.log().join('\n');
    expect(log).toContain('Fondos para la Victoria');
    expect(log).toContain('Boss del Acto 5: Niebla Azul');
    engine.stop();
  });
});

describe('GameEngineService — O1 catch-up por suspensión', () => {
  it('acredita un salto de reloj una sola vez y sigue con el tick normal', () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    const stateService = TestBed.inject(GameStateService);
    stateService.setState({ ...engine.state, cps: 10, totalCoffee: 3000, cpsMilestones: 4 });

    const t0 = Date.now();
    engine.tick(t0);
    engine.tick(t0 + 60_000);
    const afterJump = engine.state.coffee;
    // Primer tick (10) + 59 s × 5/s (295) + el tick normal de 1 s (10).
    expect(afterJump).toBe(315);
    expect(engine.log().join('\n')).toContain('tiempo suspendido');

    engine.tick(t0 + 61_000);
    expect(engine.state.coffee - afterJump).toBeCloseTo(10, 5);
    engine.stop();
  });
});

describe('GameEngineService — O3 save corrupto', () => {
  function corruptKeys(): string[] {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith('coffee-world-state.corrupt.')) keys.push(key);
    }
    return keys;
  }

  it('conserva el raw, avisa y arranca de cero', () => {
    localStorage.clear();
    localStorage.setItem('coffee-world-state', '{esto no es json');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);

    expect(engine.state.coffee).toBe(0);
    expect(corruptKeys().length).toBe(1);
    expect(engine.log().join('\n')).toContain('dañado');
    // El jugador no ve claves internas de localStorage; la copia queda en consola.
    expect(engine.log().join('\n')).not.toContain('coffee-world-state.corrupt.');
    engine.stop();
    localStorage.clear();
  });

  it('sin save no muestra el aviso de corrupción', () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    expect(engine.log().join('\n')).not.toContain('dañado');
    engine.stop();
  });
});

describe('GameEngineService — O4 autosave ante cierre anormal', () => {
  it('guarda en pagehide y en visibilitychange a hidden', () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    engine.start();

    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem('coffee-world-state')).not.toBeNull();

    localStorage.removeItem('coffee-world-state');
    const original = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(localStorage.getItem('coffee-world-state')).not.toBeNull();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });

    engine.stop();
    if (original) Object.defineProperty(document, 'visibilityState', original);
    localStorage.clear();
  });
});

describe('GameEngineService — O9 checkpoint real', () => {
  it('guardar escribe el slot de checkpoint y cargar lo recupera', () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    const stateService = TestBed.inject(GameStateService);

    stateService.setState({ ...engine.state, coffee: 123, totalCoffee: 123 });
    const saved = engine.execute('save');
    expect(saved.join(' ')).toContain('Checkpoint');
    expect(localStorage.getItem('coffee-world-checkpoint')).not.toBeNull();

    stateService.setState({ ...engine.state, coffee: 1, totalCoffee: 1 });
    const loaded = engine.execute('load');
    expect(engine.state.coffee).toBe(123);
    expect(loaded.join('\n')).toContain('Checkpoint recargado');
    engine.stop();
    localStorage.clear();
  });

  it('el banner distingue el autosave del checkpoint', () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    const stateService = TestBed.inject(GameStateService);

    stateService.setState({ ...engine.state, coffee: 55, totalCoffee: 55 });
    engine.execute('work'); // guarda en el autosave
    stateService.setState({ ...engine.state, coffee: 1, totalCoffee: 1 });
    const loaded = engine.execute('load');
    expect(loaded.join('\n')).toContain('Autoguardado recargado');
    expect(loaded.join('\n')).not.toContain('Checkpoint recargado');
    engine.stop();
    localStorage.clear();
  });

  it('reiniciar limpia autosave y checkpoint', () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    engine.execute('save');
    localStorage.setItem('coffee-world-state', serializeState(createInitialState()));

    engine.reset();
    expect(localStorage.getItem('coffee-world-checkpoint')).toBeNull();
    expect(localStorage.getItem('coffee-world-state')).toBeNull();
    engine.stop();
    localStorage.clear();
  });
});

describe('GameEngineService — O10 multipestaña', () => {
  it('no autoguarda si otra pestaña tiene el lock y avisa', () => {
    localStorage.clear();
    localStorage.setItem('coffee-world-tab-lock', JSON.stringify({ id: 'otra-pestana', ts: Date.now() }));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    const stateService = TestBed.inject(GameStateService);
    stateService.setState({ ...engine.state, coffee: 42, totalCoffee: 42 });

    const warning = engine.log().join('\n');
    expect(warning).toContain('Otra pestaña');
    expect(warning).toContain('no va a autoguardar');
    expect(warning).not.toContain('esperá a que se libere');

    const messages = engine.execute('save');
    expect(messages.join(' ')).toContain('No se guardó el checkpoint');
    expect(messages.join(' ')).not.toContain('esperá a que se libere');
    expect(localStorage.getItem('coffee-world-checkpoint')).toBeNull();

    // Si el lock vence, esta pestaña lo retoma y vuelve a guardar.
    localStorage.setItem('coffee-world-tab-lock', JSON.stringify({ id: 'otra-pestana', ts: Date.now() - 10_000 }));
    engine.execute('work');
    expect(localStorage.getItem('coffee-world-state')).not.toBeNull();
    engine.stop();
    localStorage.clear();
  });

  it('un storage event de otra pestaña no permite guardar estado viejo al liberarse el lock', () => {
    localStorage.clear();
    const frozen = new GameEngineService(new SaveLoadService(), new GameStateService());
    frozen.start();

    // Otra pestaña guardó progreso nuevo y tiene el lock.
    const newer = createInitialState();
    newer.coffee = 500;
    newer.totalCoffee = 500;
    newer.lastSeen = Date.now();
    localStorage.setItem('coffee-world-state', serializeState(newer));
    const lock = JSON.stringify({ id: 'otra-pestana', ts: Date.now() });
    localStorage.setItem('coffee-world-tab-lock', lock);
    window.dispatchEvent(new StorageEvent('storage', { key: 'coffee-world-tab-lock', newValue: lock }));

    // La otra pestaña libera el lock; la congelada no debe escribir su estado viejo.
    localStorage.removeItem('coffee-world-tab-lock');
    frozen.state.coffee = 1;
    frozen.state.totalCoffee = 1;
    frozen.tick(Date.now());
    expect(frozen.state.coffee).toBe(500);
    expect(frozen.log().join('\n')).toContain('Recargué el último guardado');

    frozen.execute('work');
    expect(JSON.parse(localStorage.getItem('coffee-world-state')!).totalCoffee).toBeGreaterThanOrEqual(500);
    frozen.stop();
    localStorage.clear();
  });

  it('no loguea recarga al volver del background si el save no es más nuevo', () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    const stateService = TestBed.inject(GameStateService);
    engine.start();
    stateService.setState({ ...engine.state, coffee: 50, totalCoffee: 50 });
    engine.execute('work');

    const original = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));

    expect(engine.log().join('\n')).not.toContain('Recargué el último guardado');
    engine.stop();
    if (original) Object.defineProperty(document, 'visibilityState', original);
    localStorage.clear();
  });

  it('al tomar el lock recarga el save más nuevo y nunca pisa progreso viejo', () => {
    localStorage.clear();
    const owner = new GameEngineService(new SaveLoadService(), new GameStateService());
    owner.start();
    const follower = new GameEngineService(new SaveLoadService(), new GameStateService());
    expect(follower.log().join('\n')).toContain('Otra pestaña');

    // La dueña avanza y guarda.
    owner.state.coffee = 999;
    owner.state.totalCoffee = 999;
    owner.execute('work');
    const ownerCoffee = owner.state.coffee;
    expect(JSON.parse(localStorage.getItem('coffee-world-state')!).coffee).toBe(ownerCoffee);

    // La pestaña vieja no puede guardar mientras la dueña vive.
    follower.state.coffee = 1;
    follower.state.totalCoffee = 1;
    follower.execute('save');
    expect(localStorage.getItem('coffee-world-checkpoint')).toBeNull();

    // La dueña cierra; la otra recarga el autosave antes de tomar el lock.
    owner.stop();
    follower.tick(Date.now());
    expect(follower.state.coffee).toBe(ownerCoffee);
    expect(follower.log().join('\n')).toContain('Recargué el último guardado');

    // Ya puede escribir, y escribe el estado recargado (no el viejo).
    follower.execute('mail');
    expect(JSON.parse(localStorage.getItem('coffee-world-state')!).totalCoffee).toBeGreaterThanOrEqual(ownerCoffee);
    follower.stop();
    localStorage.clear();
  });

  it('al ocultarse la dueña, la follower recarga y la dueña no pisa al volver', () => {
    localStorage.clear();
    const owner = new GameEngineService(new SaveLoadService(), new GameStateService());
    owner.start();
    const follower = new GameEngineService(new SaveLoadService(), new GameStateService());

    owner.state.coffee = 500;
    owner.state.totalCoffee = 500;
    owner.execute('work');
    const ownerCoffee = owner.state.coffee;

    const original = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));

    follower.tick(Date.now());
    expect(follower.state.coffee).toBe(ownerCoffee);

    // La dueña vuelve: ve el lock de la follower y no escribe estado viejo.
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(JSON.parse(localStorage.getItem('coffee-world-state')!).coffee).toBe(follower.state.coffee);

    owner.stop();
    follower.stop();
    if (original) Object.defineProperty(document, 'visibilityState', original);
    localStorage.clear();
  });
});

describe('GameEngineService — O27 log interno', () => {
  it('topa el arreglo de log aunque el DOM ya recorte', () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    for (let i = 0; i < 5100; i += 1) engine.pushLog([`linea ${i}`]);
    expect(engine.log().length).toBe(5000);
    expect(engine.log()[engine.log().length - 1]).toBe('linea 5099');
    engine.stop();
    localStorage.clear();
  });
});

describe('GameEngineService — O6/O7 backup corrupto', () => {
  function corruptKeys(): string[] {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith('coffee-world-state.corrupt.')) keys.push(key);
    }
    return keys;
  }

  function injectEngine(): GameEngineService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    return TestBed.inject(GameEngineService);
  }

  it('rota las copias corruptas y conserva una sola', () => {
    localStorage.clear();
    localStorage.setItem('coffee-world-state.corrupt.1', 'vieja');
    localStorage.setItem('coffee-world-state.corrupt.2', 'vieja2');
    localStorage.setItem('coffee-world-state', '{roto');
    const engine = injectEngine();
    expect(corruptKeys().length).toBe(1);
    engine.stop();
    localStorage.clear();
  });

  it('autosave dañado + checkpoint sano: recupera, limpia y no re-respalda en cada recarga', () => {
    localStorage.clear();
    const good = createInitialState();
    good.coffee = 321;
    good.totalCoffee = 321;
    good.lastSeen = Date.now();
    localStorage.setItem('coffee-world-state', '{autosave roto');
    localStorage.setItem('coffee-world-checkpoint', serializeState(good));

    const first = injectEngine();
    expect(first.state.coffee).toBe(321);
    expect(first.log().join('\n')).toContain('recuperó el checkpoint');
    expect(localStorage.getItem('coffee-world-state')).toBeNull();
    expect(corruptKeys().length).toBe(1);
    first.stop();

    const second = injectEngine();
    expect(second.log().join('\n')).not.toContain('dañado');
    expect(corruptKeys().length).toBe(1);
    second.stop();
    localStorage.clear();
  });

  it('cargar explícito con checkpoint corrupto y autosave válido muestra aviso', () => {
    localStorage.clear();
    const auto = createInitialState();
    auto.coffee = 77;
    auto.totalCoffee = 77;
    auto.lastSeen = Date.now();
    localStorage.setItem('coffee-world-state', serializeState(auto));

    const engine = injectEngine();
    expect(engine.log().join('\n')).not.toContain('dañado');
    // El checkpoint se corrompe después del arranque: la carga explícita avisa.
    localStorage.setItem('coffee-world-checkpoint', '{checkpoint roto');
    const loaded = engine.execute('load');
    expect(loaded.join('\n')).toContain('dañado');
    expect(loaded.join('\n')).toContain('recuperó el autoguardado');
    expect(engine.state.coffee).toBe(77);
    expect(localStorage.getItem('coffee-world-checkpoint')).toBeNull();
    expect(corruptKeys().length).toBe(1);
    engine.stop();
    localStorage.clear();
  });
});

describe('GameEngineService — O1 gaps chicos de tick', () => {
  it('acredita fracciones de 1–2,5 s en vez de descartarlas', () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    const stateService = TestBed.inject(GameStateService);
    stateService.setState({ ...engine.state, cps: 10, totalCoffee: 3000, cpsMilestones: 4 });

    const t0 = Date.now();
    engine.tick(t0);          // +10 (tick normal)
    engine.tick(t0 + 1500);   // +10 normal + 2,5 por 0,5 s al 50%
    expect(engine.state.coffee).toBeCloseTo(22.5, 5);
    engine.tick(t0 + 3000);   // otro gap chico: +10 + 2,5
    expect(engine.state.coffee).toBeCloseTo(35, 5);
    engine.tick(t0 + 5000);   // gap de 2 s: +10 + 5
    expect(engine.state.coffee).toBeCloseTo(50, 5);
    expect(engine.log().join('\n')).toContain('tiempo suspendido');
    engine.stop();
    localStorage.clear();
  });

  it('O13: con Finde activo, las derivas de 1 ms del tick no llenan el log', () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    const engine = TestBed.inject(GameEngineService);
    const stateService = TestBed.inject(GameStateService);
    stateService.setState({
      ...engine.state,
      cps: 10,
      totalCoffee: 3000,
      cpsMilestones: 4,
      thursdayModeUnlocked: true,
      thursdayTime: 32400,
      fridayUnlocked: true,
      fridayEndTime: Date.now() + 600_000
    });

    const t0 = Date.now();
    engine.tick(t0);
    const before = engine.log().filter(line => line.includes('Buen Finde')).length;
    for (let i = 1; i <= 5; i++) {
      engine.tick(t0 + i * 1001); // deriva de 1 ms por tick
    }

    expect(engine.log().filter(line => line.includes('Buen Finde'))).toHaveLength(before);
    engine.stop();
    localStorage.clear();
  });
});

describe('GameEngineService — O9/3 cargar el más reciente', () => {
  function injectEngine(): GameEngineService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    return TestBed.inject(GameEngineService);
  }

  function savedWith(coffee: number, lastSeen: number): string {
    const state = createInitialState();
    state.coffee = coffee;
    state.totalCoffee = coffee;
    state.lastSeen = lastSeen;
    return serializeState(state);
  }

  it('cargar sin slot usa el checkpoint; cargar auto usa el autosave (reproducción QA)', () => {
    localStorage.clear();
    const now = Date.now();
    // Autosave más nuevo (120) y checkpoint más viejo (100).
    localStorage.setItem('coffee-world-state', savedWith(120, now - 5000));
    localStorage.setItem('coffee-world-checkpoint', savedWith(100, now - 10_000));
    const engine = injectEngine();
    const stateService = TestBed.inject(GameStateService);

    stateService.setState({ ...engine.state, coffee: 1, totalCoffee: 1 });
    const loaded = engine.execute('load');
    expect(engine.state.coffee).toBe(100);
    expect(loaded.join('\n')).toContain('Checkpoint recargado');

    stateService.setState({ ...engine.state, coffee: 1, totalCoffee: 1 });
    const auto = engine.execute('cargar auto');
    expect(engine.state.coffee).toBe(120);
    expect(auto.join('\n')).toContain('Autoguardado recargado');
    engine.stop();
    localStorage.clear();
  });

  it('reproducción QA: guardar → trabajar → cargar=100, cargar auto=120', () => {
    localStorage.clear();
    const engine = injectEngine();
    const stateService = TestBed.inject(GameStateService);
    stateService.setState({ ...engine.state, coffee: 100, totalCoffee: 100 });

    engine.execute('save');       // checkpoint 100
    engine.execute('work');       // autosave 120
    expect(JSON.parse(localStorage.getItem('coffee-world-state')!).coffee).toBe(120);

    expect(engine.execute('load').join('\n')).toContain('Checkpoint recargado');
    expect(engine.state.coffee).toBe(100);

    expect(engine.execute('cargar auto').join('\n')).toContain('Autoguardado recargado');
    expect(engine.state.coffee).toBe(120);
    engine.stop();
    localStorage.clear();
  });

  it('cargar sin checkpoint usa el autosave', () => {
    localStorage.clear();
    localStorage.setItem('coffee-world-state', savedWith(120, Date.now() - 5000));
    const engine = injectEngine();
    const stateService = TestBed.inject(GameStateService);

    stateService.setState({ ...engine.state, coffee: 1, totalCoffee: 1 });
    const loaded = engine.execute('load');
    expect(engine.state.coffee).toBe(120);
    expect(loaded.join('\n')).toContain('Autoguardado recargado');
    engine.stop();
    localStorage.clear();
  });

  it('cargar sin slot usa el checkpoint aunque el autosave sea más nuevo', () => {
    localStorage.clear();
    const now = Date.now();
    localStorage.setItem('coffee-world-state', savedWith(111, now - 10_000));
    localStorage.setItem('coffee-world-checkpoint', savedWith(222, now - 5000));
    const engine = injectEngine();
    const stateService = TestBed.inject(GameStateService);

    stateService.setState({ ...engine.state, coffee: 1, totalCoffee: 1 });
    const loaded = engine.execute('load');
    expect(engine.state.coffee).toBe(222);
    expect(loaded.join('\n')).toContain('Checkpoint recargado');
    engine.stop();
    localStorage.clear();
  });

  it('cargar checkpoint fuerza el checkpoint aunque el autosave sea más nuevo', () => {
    localStorage.clear();
    const now = Date.now();
    localStorage.setItem('coffee-world-state', savedWith(111, now - 5000));
    localStorage.setItem('coffee-world-checkpoint', savedWith(222, now - 10_000));
    const engine = injectEngine();
    const stateService = TestBed.inject(GameStateService);

    stateService.setState({ ...engine.state, coffee: 1, totalCoffee: 1 });
    const loaded = engine.execute('cargar checkpoint');
    expect(engine.state.coffee).toBe(222);
    expect(loaded.join('\n')).toContain('Checkpoint recargado');
    engine.stop();
    localStorage.clear();
  });

  it('cargar auto fuerza el autosave aunque el checkpoint sea más nuevo', () => {
    localStorage.clear();
    const now = Date.now();
    localStorage.setItem('coffee-world-state', savedWith(111, now - 10_000));
    localStorage.setItem('coffee-world-checkpoint', savedWith(222, now - 5000));
    const engine = injectEngine();
    const stateService = TestBed.inject(GameStateService);

    stateService.setState({ ...engine.state, coffee: 1, totalCoffee: 1 });
    const loaded = engine.execute('cargar auto');
    expect(engine.state.coffee).toBe(111);
    expect(loaded.join('\n')).toContain('Autoguardado recargado');
    engine.stop();
    localStorage.clear();
  });
});

describe('GameEngineService — importar persistencia real', () => {
  function injectEngine(): GameEngineService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    return TestBed.inject(GameEngineService);
  }

  function payload(coffee: number): string {
    const state = createInitialState();
    state.coffee = coffee;
    state.totalCoffee = coffee;
    state.lastSeen = Date.now();
    return serializeState(state);
  }

  it('si el lock es de otra pestaña no reporta guardada ni deja checkpoint', () => {
    localStorage.clear();
    localStorage.setItem('coffee-world-tab-lock', JSON.stringify({ id: 'otra-pestana', ts: Date.now() }));
    const engine = injectEngine();
    const stateService = TestBed.inject(GameStateService);
    stateService.setState({ ...engine.state, coffee: 5, totalCoffee: 5 });

    const messages = engine.execute(`importar ${payload(432)}`);
    expect(engine.state.coffee).toBe(5);
    expect(messages.join(' ')).toContain('No pude importar');
    expect(messages.join(' ')).not.toContain('guardada');
    expect(localStorage.getItem('coffee-world-checkpoint')).toBeNull();
    engine.stop();
    localStorage.clear();
  });

  it('importar exitoso alinea autosave y checkpoint', () => {
    localStorage.clear();
    const engine = injectEngine();
    expect(engine.importState(payload(432))).toBe(true);
    expect(JSON.parse(localStorage.getItem('coffee-world-state')!).coffee).toBe(432);
    expect(JSON.parse(localStorage.getItem('coffee-world-checkpoint')!).coffee).toBe(432);
    engine.stop();
    localStorage.clear();
  });
});

describe('GameEngineService — anuncios (A1/M1)', () => {
  function injectEngine(): GameEngineService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [GameEngineService] });
    return TestBed.inject(GameEngineService);
  }

  it('A1: expone un anuncio inicial breve con offline e hitos', () => {
    localStorage.clear();
    const saved = createInitialState();
    saved.cps = 10;
    saved.totalCoffee = 1200;
    saved.cpsMilestones = 0;
    saved.lastSeen = Date.now() - 2 * 60 * 60 * 1000;
    localStorage.setItem('coffee-world-state', serializeState(saved));

    const engine = injectEngine();
    const initial = engine.initialAnnouncement().join('\n');

    expect(initial).toContain('Volviste');
    expect(initial).toContain('Hitos iniciales');
    expect(initial).toContain('Partida recargada');
    // El detalle técnico queda solo en el scrollback visual.
    expect(initial).not.toContain('CPS offline');
    expect(engine.initialAnnouncement().length).toBeLessThanOrEqual(3);
    engine.stop();
    localStorage.clear();
  });

  it('A1: al volver a la pestaña anuncia un resumen breve y deja el detalle técnico en el log', () => {
    localStorage.clear();
    const engine = injectEngine();
    const stateService = TestBed.inject(GameStateService);
    stateService.setState({ ...engine.state, cps: 10, totalCoffee: 3000, cpsMilestones: 4 });
    engine.tick(100_000);
    const beforeLog = engine.log().length;

    (engine as unknown as { catchUpSuspended(now: number): void }).catchUpSuspended(160_000);

    const announced = engine.announcement()?.text ?? '';
    expect(announced).toContain('Volviste: +');
    expect(announced).toContain('Partida recargada');
    expect(announced).not.toContain('CPS offline');
    expect(announced.split('Partida recargada').length - 1).toBe(1);
    // El detalle técnico sigue disponible en el scrollback.
    expect(engine.log().slice(beforeLog).join('\n')).toContain('CPS offline');
    engine.stop();
    localStorage.clear();
  });

  it('M1: cada lote de log emite un id nuevo aunque el texto se repita', () => {
    localStorage.clear();
    const engine = injectEngine();
    engine.pushLog(['✅ Mismo mensaje.']);
    const first = engine.announcement();
    engine.pushLog(['✅ Mismo mensaje.']);
    const second = engine.announcement();

    expect(second?.text).toBe(first?.text);
    expect(second?.id).toBeGreaterThan(first?.id ?? 0);
    engine.stop();
    localStorage.clear();
  });
});
