import { describe, it, expect } from 'vitest';
import { CANONICAL_COMMANDS, COMMAND_ALIASES, runCommand } from './commands';
import { createInitialState, deserializeState, GameState, serializeState } from './game-engine';
import { BOSS_COUNTER_BASE, BOSS_COUNTER_PER_ACT, DEV_SECRET, DIALOGUES, INITIAL_BOSSES, ROGUELIKE_UNLOCK_FRIDAY_LEVEL } from './content';

function ctx(devMode = false, hasSave?: () => boolean) {
  return { devMode, now: Date.now(), random: () => 1, hasSave };
}

describe('CLI commands (Fase 5)', () => {
  it('help lista el arranque y remite al catálogo', () => {
    const out = runCommand(createInitialState(), 'help', ctx());
    expect(out.messages.join('\n')).toContain('EMPEZAR ACÁ');
    expect(out.messages.join('\n')).toContain('ayuda todo');
  });

  it('status reporta estadísticas y acto', () => {
    const state = createInitialState();
    state.coffee = 42;
    const out = runCommand(state, 'status', ctx());
    expect(out.messages.join(' ')).toContain('Café disponible: 42');
    expect(out.messages.join(' ')).toContain('Acto 1');
  });

  it('buy informa éxito real', () => {
    const state = createInitialState();
    state.coffee = 100;
    state.totalCoffee = 100;
    const out = runCommand(state, 'buy machine', ctx());
    expect(out.messages.join(' ')).toContain('Compraste Máquina Verde');
    expect(out.messages.join(' ')).toMatch(/por \d+ café/);
    expect(out.messages.join(' ')).toMatch(/Te quedan \d+/);
    expect(out.messages.join(' ')).toMatch(/CPS: \d+/);
    expect(state.upgrades.upgrade1.owned).toBe(1);
  });

  it('buy informa fallo sin café suficiente', () => {
    const state = createInitialState();
    state.coffee = 1;
    const out = runCommand(state, 'buy machine', ctx());
    expect(out.messages.join(' ')).toContain('No te alcanza');
    expect(out.messages.join(' ')).toContain('cuesta');
    expect(out.messages.join(' ')).toContain('tenés');
    expect(out.messages.join(' ')).not.toContain('Compraste');
  });

  it('buy sin argumento usa el catálogo agrupado', () => {
    const state = createInitialState();
    state.coffee = 50;
    const out = runCommand(state, 'buy', ctx());
    const text = out.messages.join('\n');
    expect(text).toContain('Máquina Verde');
    expect(text).toContain('10 café');
    expect(text).toContain('Alcanza ahora:');
    expect(text).toContain('Próxima:');
    expect(text).toContain('comprar maquina');
    expect(text).not.toContain('No existe ""');
  });

  it('comando desconocido sugiere el más cercano', () => {
    const out = runCommand(createInitialState(), 'sttus', ctx());
    const text = out.messages.join(' ');
    expect(text).toContain('No conozco "sttus"');
    expect(text).toContain('¿Quisiste decir "estado (status)"?');
    expect(text).toContain('ayuda');
  });

  it('fight en mazmorra engancha adyacente y ataca', () => {
    const state = createInitialState();
    state.charisma = 100;
    state.coffeeStrength = 100;
    runCommand(state, 'explore sala de reuniones', ctx());
    // player at (2,2), monster at (1,2) west - adjacent
    const out = runCommand(state, 'fight', { ...ctx(), now: 100000 });
    expect(out.messages.join('\n')).toContain('Enganchaste a Actitud Tóxica');
    expect(out.messages.join('\n')).toMatch(/⚔️ Atacás a Actitud Tóxica: -\d+ HP\. Vos \d+\/\d+ · Actitud Tóxica/);
  });

  it('fight con jefe adyacente ataca una vez sin cooldown en el mismo turno', () => {
    const state = createInitialState();
    state.charisma = 10;
    state.coffeeStrength = 10;
    state.totalCoffee = state.bosses[0].spawnAt;
    runCommand(state, 'explore sala de reuniones', ctx());
    state.playerPos = { x: 2, y: 2 }; // adyacente al sur del jefe en (2,1)
    state.currentBoss = null;
    state.currentMonster = null;
    const out = runCommand(state, 'fight', { ...ctx(), now: 100000 });
    const text = out.messages.join('\n');
    expect(text).toContain('Enganchaste a Damián Rebelde');
    expect(text).toMatch(/⚔️ Atacás a Damián Rebelde: -\d+ HP\. Vos \d+\/\d+ · Damián Rebelde/);
    expect(text).toContain('contraataca');
    expect(text).not.toContain('⏳');

    const statusText = runCommand(state, 'status', ctx()).messages.join('\n');
    expect(statusText).toContain('⚔️ En combate: Damián Rebelde');
    expect(statusText).not.toContain('te espera');
    expect(statusText).toContain('Total juntado: 3.000');
  });

  it('list upgrades muestra costos', () => {
    const out = runCommand(createInitialState(), 'list upgrades', ctx());
    expect(out.messages.length).toBeGreaterThan(1);
    expect(out.messages.join('\n')).toContain('Máquina Verde');
  });

  it('dungeons lista la primera mazmorra del acto 1', () => {
    const out = runCommand(createInitialState(), 'dungeons', ctx());
    expect(out.messages.join(' ')).toContain('Sala de Reuniones');
  });

  it('dungeons lista displayName, comando copiable y estado sin claves internas', () => {
    const state = createInitialState();
    const text = runCommand(state, 'dungeons', ctx()).messages.join('\n');
    for (const key of Object.keys(state.dungeonMaps)) {
      expect(text).not.toContain(key);
    }
    expect(text).toContain('Sala de Reuniones');
    expect(text).toContain('explorar sala de reuniones');
    expect(text).toContain('🔒 acto 2');

    state.defeatedBosses = ['Damián Rebelde'];
    state.totalCoffee = 8100;
    const advanced = runCommand(state, 'dungeons', ctx()).messages.join('\n');
    expect(advanced).toContain('⚔️ jefe disponible');
    expect(advanced).toContain('✅ completada');
  });

  it('explore acepta clave interna, displayName y alias con o sin tildes', () => {
    for (const query of ['salaReuniones', 'Sala de Reuniones', 'sala reuniones', 'salareuniones']) {
      const state = createInitialState();
      runCommand(state, `explore ${query}`, ctx());
      expect(state.inDungeon).toBe(true);
      expect(state.currentDungeonKey).toBe('salaReuniones');
    }

    for (const query of ['cafetería oscura', 'cafeteria oscura', 'Cafetería Oscura', 'cafeteriaOscura']) {
      const state = createInitialState();
      state.defeatedBosses = ['Damián Rebelde'];
      state.totalCoffee = 4000;
      runCommand(state, `explore ${query}`, ctx());
      expect(state.inDungeon).toBe(true);
      expect(state.currentDungeonKey).toBe('cafeteriaOscura');
    }
  });

  it('los avisos de jefe usan displayName y el comando copiable', () => {
    const state = createInitialState();
    state.totalCoffee = 3600;
    const entering = runCommand(state, 'explore sala de reuniones', ctx()).messages.join('\n');
    expect(entering).toContain('⚔️ Damián Rebelde te espera en Sala de Reuniones.');
    expect(entering).toContain('Escribí: explorar sala de reuniones');
    expect(entering).not.toContain('salaReuniones');

    const pending = runCommand(state, 'boss', ctx()).messages.join('\n');
    expect(pending).toContain('Damián Rebelde te espera en Sala de Reuniones.');
    expect(pending).toContain('Estás dentro: usá "pelear"');
    expect(pending).not.toContain('Escribí: explorar');
    expect(pending).not.toContain('salaReuniones');
  });

  it('status, map y boss muestran la vida del jugador', () => {
    const state = createInitialState();
    expect(runCommand(state, 'status', ctx()).messages.join('\n')).toContain('❤️ Vida: 100/100');

    state.totalCoffee = 3600;
    const entering = runCommand(state, 'explore sala de reuniones', ctx());
    expect(entering.messages.join('\n')).toContain('❤️ Vida: 100/100');
    runCommand(state, 'go north', ctx());

    const bossState = runCommand(state, 'boss', ctx()).messages.join('\n');
    expect(bossState).toContain('❤️ Vida: 100/100');
    expect(state.currentBoss?.name).toBe('Damián Rebelde');
  });

  it('rogue con una run activa re-emite el evento actual', () => {
    const state = createInitialState();
    runCommand(state, 'setpostgame', ctx(true));
    runCommand(state, 'rogue', ctx(true));
    const again = runCommand(state, 'rogue', ctx(true)).messages.join('\n');
    expect(again).toContain('Ya hay una partida en curso');
    expect(again).toContain('Evento 1/5 — Reunión Urgente');
    expect(again).toContain('Reserva: 80');
  });

  it('explore bloqueado no entra', () => {
    const state = createInitialState();
    const out = runCommand(state, 'explore cafeteria oscura', ctx());
    expect(out.messages.join(' ')).toContain('se abre en el Acto 2');
    expect(state.inDungeon).toBe(false);
  });

  it('explore + go + fight en dungeon', () => {
    const state = createInitialState();
    state.defeatedBosses = ['Damián Rebelde'];
    state.totalCoffee = 4000;
    runCommand(state, 'explore cafeteria oscura', ctx());
    expect(state.inDungeon).toBe(true);
    const startX = state.playerPos.x;
    runCommand(state, 'go east', ctx());
    expect(state.playerPos.x).toBe(startX + 1);
  });

  it('fight sin enemigos informa y no dice "Usá explore" si estás en mazmorra', () => {
    const out = runCommand(createInitialState(), 'fight', ctx());
    expect(out.messages.join(' ')).toContain('No estás en una mazmorra');
    expect(out.messages.join(' ')).toContain('explorar');

    const dungeon = createInitialState();
    dungeon.inDungeon = true;
    dungeon.currentDungeonKey = 'salaReuniones';
    const inside = runCommand(dungeon, 'fight', ctx());
    expect(inside.messages.join(' ')).toContain('No tenés ningún enemigo al lado');
    expect(inside.messages.join(' ')).not.toContain('Usá "explore"');
  });

  it('mail respeta cooldown', () => {
    const state = createInitialState();
    runCommand(state, 'mail', ctx());
    const second = runCommand(state, 'mail', ctx());
    expect(second.messages.join(' ')).toContain('Correo disponible');
  });

  it('reset exige confirmación', () => {
    const state = createInitialState();
    expect(runCommand(state, 'reset', ctx()).reset).toBeUndefined();
    expect(runCommand(state, 'reset confirm', ctx()).reset).toBe(true);
  });

  it('jueves bloqueado sin desbloqueo', () => {
    const out = runCommand(createInitialState(), 'jueves', ctx());
    expect(out.messages[0]).toBe('⏰ El Feliz Jueves se abre al derrotar a los 6 jefes y llegar a 100.000 de café total.');
    expect(out.messages[1]).toBe('Te faltan 6 jefes y 100000 café.');
  });

  it('jueves activa el modo y muestra siempre el panel completo', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    const out = runCommand(state, 'jueves', ctx());
    const text = out.messages.join('\n');
    expect(state.thursdayTime).toBe(32400);
    expect(state.favorOficina).toBe(20);
    expect(text).toContain('⏰ FELIZ JUEVES MODE — 09:00');
    expect(text).toContain('Ancleto te mira desde su taza rota');
    expect(text).toContain('30 minutos reales');
    expect(text).toContain('Arrancás con 20 de Favor de Oficina y el primer mail del jefe ya está en tu bandeja.');
    expect(text).toContain('Sobreviví las maldiciones');
    expect(text).toContain('⏰ FELIZ JUEVES — 09:00 (faltan 15h 00m · ~30 min reales)');
    expect(text).toContain('Buen Finde: 0/1000 puntos | Nivel 0 de Finde (0 Jueves exitosos)');
    expect(text).toContain('Favor de Oficina: 20/200 — se gana +10 por maldición superada, +15 al cerrar el jueves y +25 extra si llegás al Finde.');
    expect(text).toContain('Eventos activos:');
    expect(text).toContain('• Mail del Jefe (×2 cooldown de correo) — quedan 3 min 0 s · al terminar: +90 pts +10 FO');
    expect(text).not.toContain('Ninguno. Aprovechá para producir.');
    expect(text).toContain('📧 Mail del Jefe: cooldown de correo ×2 por 3 min.');
    expect(text).toContain('Próximo hito: nivel 1 (1 Jueves exitoso) con 1000 puntos.');

    const again = runCommand(state, 'jueves', ctx());
    expect(again.messages.join('\n')).not.toContain('FELIZ JUEVES MODE — 09:00');
    expect(again.messages.join('\n')).toContain('Buen Finde: 0/1000 puntos | Nivel 0 de Finde (0 Jueves exitosos)');
  });

  it('story lista los diálogos desbloqueados', () => {
    const state = createInitialState();
    state.currentDialogueIndex = 2;
    const out = runCommand(state, 'story', ctx());
    const text = out.messages.join('\n');
    expect(text).toContain('1. [Acto 1] El Inicio del Imperio Cafetero');
    expect(text).toContain('3. [Acto 1] Solicitud de Colaboración Financiera');
    expect(text).not.toContain('Respuesta Desafiante');
    expect(text).toContain('historia N');
  });

  it('story N imprime el mensaje completo', () => {
    const state = createInitialState();
    state.currentDialogueIndex = 1;
    const out = runCommand(state, 'story 2', ctx());
    const text = out.messages.join('\n');
    expect(text).toContain('2. La Cultura del Café');
    expect(text).toContain('Narrador: Ancleto');
    expect(text).toContain(DIALOGUES[1].message);
  });

  it('story con número inválido o no desbloqueado falla', () => {
    const state = createInitialState();
    state.currentDialogueIndex = 1;
    expect(runCommand(state, 'story 5', ctx()).messages.join(' ')).toContain('todavía no está desbloqueado');
    expect(runCommand(state, 'story 0', ctx()).messages.join(' ')).toContain('no está desbloqueado');
    expect(runCommand(state, 'story abc', ctx()).messages.join(' ')).toContain('inválido');
  });

  it('load sin partida guardada no miente', () => {
    const out = runCommand(createInitialState(), 'load', ctx(false, () => false));
    expect(out.load).toBeUndefined();
    expect(out.messages.join(' ')).toContain('Todavía no hay ningún guardado');
  });

  it('load con partida guardada carga de verdad', () => {
    const out = runCommand(createInitialState(), 'load', ctx(false, () => true));
    expect(out.load).toBe(true);
    // El banner lo arma el servicio después de cargar, para mostrar el save y no el estado previo.
    expect(out.messages).toEqual([]);
  });

  it('cargar auto y cargar checkpoint piden el slot explícito', () => {
    const auto = runCommand(createInitialState(), 'cargar auto', ctx(false, () => true));
    expect(auto.load).toBe(true);
    expect(auto.loadSlot).toBe('auto');

    const checkpoint = runCommand(createInitialState(), 'cargar checkpoint', ctx(false, () => true));
    expect(checkpoint.load).toBe(true);
    expect(checkpoint.loadSlot).toBe('checkpoint');

    const invalid = runCommand(createInitialState(), 'cargar otra', ctx(false, () => true));
    expect(invalid.load).toBeUndefined();
    expect(invalid.messages.join(' ')).toContain('No conozco');
  });

  it('todos los comandos canónicos y alias de §9.3 resuelven sin caer en el default', () => {
    const names = [...CANONICAL_COMMANDS, ...Object.keys(COMMAND_ALIASES), 'lista', 'listar', 'mejoras', 'logros'];
    for (const name of names) {
      const out = runCommand(createInitialState(), name, ctx(false, () => true));
      expect(out.messages.join(' '), `"${name}" no debería ser desconocido`).not.toContain('No conozco');
    }
  });

  it('thursday y su alias en español despachan al mismo comando', () => {
    const english = runCommand(createInitialState(), 'thursday', ctx(false, () => true));
    const spanish = runCommand(createInitialState(), 'jueves', ctx(false, () => true));
    expect(english.messages.join(' ')).not.toContain('No conozco');
    expect(english.messages).toEqual(spanish.messages);
  });

  it('exit fuera de mazmorra no miente', () => {
    const state = createInitialState();
    const out = runCommand(state, 'exit', ctx());
    expect(out.messages.join(' ')).toContain('No estás en una mazmorra');
    expect(state.inDungeon).toBe(false);
    expect(state.currentBoss).toBeNull();
  });

  it('map fuera de mazmorra da un mensaje real', () => {
    const out = runCommand(createInitialState(), 'map', ctx());
    expect(out.messages.join(' ')).toContain('No estás en una mazmorra');
    expect(out.messages.join(' ')).toContain('mazmorras');
    expect(out.messages.every(line => line.trim().length > 0)).toBe(true);
  });

  it('fixnan reporta cuántos valores corrigió', () => {
    const state = createInitialState();
    state.coffee = NaN as unknown as number;
    const out = runCommand(state, 'fixnan', ctx());
    expect(out.messages.join(' ')).toContain('Se corrigieron');
    expect(Number.isFinite(state.coffee)).toBe(true);
  });

  it('fixnan sin problemas informa que todo está en orden', () => {
    const out = runCommand(createInitialState(), 'fixnan', ctx());
    expect(out.messages.join(' ')).toContain('todo en orden');
  });

  it('fight no ataca al monstruo a distancia', () => {
    const state = createInitialState();
    state.charisma = 100;
    state.coffeeStrength = 100;
    runCommand(state, 'explore sala reuniones', ctx());
    runCommand(state, 'go west', ctx()); // pisa el monstruo
    expect(state.currentMonster).not.toBeNull();
    runCommand(state, 'go east', ctx()); // se aleja del tile
    state.playerPos = { x: 3, y: 3 }; // lejos de M(1,2) y B(2,1)
    state.currentMonster = null;
    const out = runCommand(state, 'fight', ctx());
    expect(out.messages.join(' ')).toContain('No tenés ningún enemigo al lado');
    expect(out.messages.join(' ')).not.toContain('Usá "explore"');
    expect(state.currentMonster).toBeNull();
  });

  it('comando secreto activa dev mode', () => {
    const out = runCommand(createInitialState(), DEV_SECRET, ctx());
    expect(out.devMode).toBe(true);
  });

  it('comandos dev funcionan', () => {
    const state = createInitialState();
    runCommand(state, 'setcoffee 5000', ctx(true));
    expect(state.coffee).toBe(5000);
    runCommand(state, 'godmode', ctx(true));
    expect(state.cps).toBe(9999);
    runCommand(state, 'defeatboss dam', ctx(true));
    expect(state.defeatedBosses).toContain('Damián Rebelde');
  });

  it('spawnboss entra a la dungeon del boss (bug corregido)', () => {
    const state = createInitialState();
    runCommand(state, 'spawnboss crisis', ctx(true));
    expect(state.currentBoss?.name).toBe('Crisis de Arganaraz');
    expect(state.inDungeon).toBe(true);
  });

  it('roguelike bloqueado antes del nivel 3 de Finde', () => {
    const out = runCommand(createInitialState(), 'rogue', ctx());
    expect(out.messages.join(' ')).toContain('El roguelike se abre al llegar al nivel 3 de Finde');
  });

  it('devhelp lista tickthursday y setpostgame', () => {
    const text = runCommand(createInitialState(), 'devhelp', ctx(true)).messages.join('\n');
    expect(text).toContain('tickthursday');
    expect(text).toContain('setpostgame');
  });

  it('setpostgame habilita el roguelike y endrun aplica cooldown de 10 min', () => {
    const state = createInitialState();
    const dev = runCommand(state, 'setpostgame', ctx(true));
    expect(dev.messages.join(' ')).toContain('🔧');
    expect(state.postGameCompleted).toBe(true);

    const started = runCommand(state, 'rogue', ctx(true));
    expect(started.messages.join('\n')).toContain('🎮 PARTIDA ROGUELIKE #1 — 5 eventos, 80 de Reserva.');
    expect(state.roguelikeModeActive).toBe(true);

    const retired = runCommand(state, 'endrun', ctx(true));
    expect(retired.messages).toEqual(['🚪 Te retiraste. Sin recompensa.', 'Próximo intento disponible en 10 minutos.']);
    expect(state.roguelikeWins).toBe(0);

    const blocked = runCommand(state, 'rogue', ctx(true));
    expect(blocked.messages.join(' ')).toContain('⏳ La próxima partida está disponible en');
    expect(state.roguelikeModeActive).toBe(false);
  });

  it('rogue + safe ×5 cierra la partida con victoria', () => {
    const state = createInitialState();
    runCommand(state, 'setpostgame', ctx(true));
    runCommand(state, 'rogue', ctx(true));
    for (let i = 0; i < 5; i++) {
      expect(runCommand(state, 'safe', ctx(true)).messages.length).toBeGreaterThan(0);
    }
    expect(state.roguelikeWins).toBe(1);
    expect(state.roguelikeModeActive).toBe(false);
    expect(state.persistentBonuses.cps).toBeCloseTo(1.02, 10);
  });

  it('bendición y emergencia requieren modo jueves', () => {
    expect(runCommand(createInitialState(), 'blessing', ctx()).messages.join(' ')).toContain('no está activo');
    expect(runCommand(createInitialState(), 'emergency', ctx()).messages.join(' ')).toContain('no está activo');
  });

  it('credits bloqueado antes de completar', () => {
    expect(runCommand(createInitialState(), 'credits', ctx()).messages.join(' ')).toContain('se desbloquean');
  });

  it('comando desconocido informa', () => {
    expect(runCommand(createInitialState(), 'xyz', ctx()).messages.join(' ')).toContain('No conozco');
  });

  it('map sin dungeon no rompe', () => {
    expect(() => runCommand(createInitialState(), 'map', ctx())).not.toThrow();
  });

  it('jueves activo muestra el Favor de Oficina en el panel', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 36000;
    state.favorOficina = 45;
    const out = runCommand(state, 'jueves', ctx());
    expect(out.messages.join('\n')).toContain('Favor de Oficina: 45/200');
  });

  it('jueves en Finde muestra solo el panel de Finde con FO, sin eventos', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.fridayUnlocked = true;
    state.fridayLevel = 2;
    state.favorOficina = 30;
    const now = 1000000;
    state.fridayEndTime = now + 599000;
    const out = runCommand(state, 'jueves', { devMode: false, now, random: () => 1 });
    expect(out.messages).toEqual([
      '🍹 BUEN FINDE ACTIVO — CPS ×3 | quedan 09:59',
      'Favor de Oficina: 30/200 | Nivel 2 de Finde (2 Jueves exitosos)',
      'Al terminar volvés al jueves a las 09:00 con 0 puntos. El nivel 2 se conserva.'
    ]);
    expect(out.messages.join('\n')).not.toContain('Eventos activos:');
  });

  it('bendición se paga con FO y reporta el saldo restante', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.favorOficina = 30;
    const out = runCommand(state, 'blessing', ctx());
    expect(out.messages).toEqual(['🙏 Bendición usada: ×2 CPS por 10 minutos. Favor de Oficina: 0/200.']);
  });

  it('emergencia en enfriamiento informa los segundos restantes', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.favorOficina = 40;
    const now = 2000000;
    state.emergencyCooldownUntil = now + 240000;
    const out = runCommand(state, 'emergency', { devMode: false, now, random: () => 1 });
    expect(out.messages).toEqual(['⏳ El café de emergencia está en enfriamiento: 04:00.']);
    expect(state.favorOficina).toBe(40);
  });
});

describe('Alias ES y help bilingüe (design §9.3)', () => {
  const fixed = (history: readonly string[] = []) => ({ devMode: false, now: 1000000, random: () => 0.5, history });

  function dispatch(esInput: string, enInput: string, setup?: (state: GameState) => void): void {
    const es = createInitialState();
    const en = createInitialState();
    setup?.(es);
    setup?.(en);
    const esOut = runCommand(es, esInput, fixed());
    const enOut = runCommand(en, enInput, fixed());
    expect(esOut.messages).toEqual(enOut.messages);
    expect(esOut.save).toBe(enOut.save);
    expect(es).toEqual(en);
  }

  it('los 6 alias de §9.4 despachan igual que sus versiones EN', () => {
    dispatch('ayuda', 'help');
    dispatch('estado', 'status', state => { state.coffee = 42; });
    dispatch('comprar maquina', 'buy machine', state => { state.coffee = 100; });
    dispatch('explorar sala de reuniones', 'explore sala de reuniones');
    dispatch('bendicion', 'blessing', state => {
      state.thursdayModeUnlocked = true;
      state.thursdayTime = 32400;
      state.favorOficina = 30;
    });
    dispatch('arriesgar', 'risk', state => {
      state.postGameCompleted = true;
      state.roguelikeModeActive = true;
    });
  });

  it('normaliza minúsculas, tildes y espacios sobrantes', () => {
    const state = createInitialState();
    runCommand(state, '  EXPLORAR   Sala   DE Reuniones  ', fixed());
    expect(state.currentDungeonKey).toBe('salaReuniones');

    const withTilde = createInitialState();
    withTilde.thursdayModeUnlocked = true;
    withTilde.thursdayTime = 32400;
    withTilde.favorOficina = 30;
    const withoutTilde = createInitialState();
    withoutTilde.thursdayModeUnlocked = true;
    withoutTilde.thursdayTime = 32400;
    withoutTilde.favorOficina = 30;
    expect(runCommand(withTilde, 'bendición', fixed()).messages).toEqual(
      runCommand(withoutTilde, 'bendicion', fixed()).messages
    );
  });

  it('lista/listar/mejoras y logros resuelven a list con su target', () => {
    const upgrades = runCommand(createInitialState(), 'list upgrades', fixed()).messages;
    for (const input of ['lista mejoras', 'listar mejoras', 'mejoras']) {
      expect(runCommand(createInitialState(), input, fixed()).messages).toEqual(upgrades);
    }
    const achievements = runCommand(createInitialState(), 'list achievements', fixed()).messages;
    for (const input of ['lista logros', 'listar logros', 'logros']) {
      expect(runCommand(createInitialState(), input, fixed()).messages).toEqual(achievements);
    }
  });

  it('reiniciar acepta confirmar y sin confirmación solo advierte', () => {
    const ask = runCommand(createInitialState(), 'reiniciar', fixed());
    expect(ask.messages).toEqual(['⚠️ Esto borra toda la partida y no se puede deshacer. Si estás seguro, escribí "reiniciar confirmar".']);
    expect(ask.reset).toBeUndefined();

    const es = runCommand(createInitialState(), 'reiniciar confirmar', fixed());
    const en = runCommand(createInitialState(), 'reset confirm', fixed());
    expect(es.reset).toBe(true);
    expect(es.messages).toEqual(en.messages);
  });

  it('las direcciones aceptan ES, iniciales y EN', () => {
    for (const [es, en] of [['norte', 'north'], ['n', 'north'], ['sur', 'south'], ['este', 'east'], ['oeste', 'west'], ['o', 'west']]) {
      const esState = createInitialState();
      runCommand(esState, 'explore sala de reuniones', fixed());
      runCommand(esState, `ir ${es}`, fixed());
      const enState = createInitialState();
      runCommand(enState, 'explore sala de reuniones', fixed());
      runCommand(enState, `go ${en}`, fixed());
      expect(esState.playerPos).toEqual(enState.playerPos);
    }
    const bad = runCommand(createInitialState(), 'ir arriba', fixed());
    expect(bad.messages).toEqual(['🧭 Movete con "ir norte", "ir sur", "ir este" o "ir oeste".']);
  });

  it('limpiar pide clearLog, confirma y el historial imprime los comandos numerados', () => {
    const clear = runCommand(createInitialState(), 'limpiar', fixed());
    expect(clear.clearLog).toBe(true);
    expect(clear.messages.join(' ')).toContain('Pantalla limpia');

    const history = runCommand(createInitialState(), 'historial', fixed(['help', 'estado']));
    expect(history.messages).toEqual(['1  help', '2  estado']);
  });

  it('ayuda todo imprime Próximamente, Glosario y catálogo', () => {
    const text = runCommand(createInitialState(), 'ayuda todo', fixed()).messages.join('\n');
    expect(text).toContain('=== PRÓXIMAMENTE ===');
    expect(text).toContain('🔒 Feliz Jueves');
    expect(text).toContain('🔒 Bendición y emergencia — dentro del Feliz Jueves.');
    expect(text).toContain('=== GLOSARIO ===');
    expect(text).toContain('=== CATÁLOGO ===');
    expect(text).toContain('jueves (thursday)');
  });

  it('help imprime la ayuda por capas del deck §8', () => {
    const messages = runCommand(createInitialState(), 'help', fixed()).messages;
    const text = messages.join('\n');
    expect(text).toContain('=== EMPEZAR ACÁ ===');
    expect(text).toContain('1. trabajar (work)');
    expect(text).toContain('Escribí "ayuda todo" para el catálogo completo.');
    expect(text).not.toContain('=== PRÓXIMAMENTE ===');
    expect(text).not.toContain('=== GLOSARIO ===');
    expect(runCommand(createInitialState(), 'ayuda', fixed()).messages).toEqual(messages);
    expect(runCommand(createInitialState(), 'comandos', fixed()).messages).toEqual(messages);
  });

  it('O12: la ayuda corta descubre autoguardado, checkpoint, cargar y reiniciar', () => {
    const messages = runCommand(createInitialState(), 'ayuda', fixed()).messages;
    const text = messages.join('\n');
    expect(text).toContain('autoguardado');
    expect(text).toContain('"guardar" crea un checkpoint');
    expect(text).toContain('"cargar" lo recupera');
    expect(text).toContain('"cargar auto" trae el autoguardado');
    expect(text).toContain('más reciente; "cargar checkpoint" trae el checkpoint.');
    expect(text).toContain('"reiniciar" pide confirmación');
    expect(text).not.toContain('"cargar" lo recupera (o el más reciente)');
    const start = messages.findIndex(line => line.includes('Guardado:'));
    const guardado = messages.slice(start, start + 4);
    expect(guardado).toHaveLength(4);
    expect(guardado.join(' ')).toContain('"reiniciar" pide confirmación');
    expect(guardado.every(line => line.length <= 80)).toBe(true);
  });

  it('O18: el glosario explica que el nivel de Finde son Jueves exitosos', () => {
    const text = runCommand(createInitialState(), 'ayuda todo', fixed()).messages.join('\n');
    expect(text).toContain('Nivel de Finde: cuántos Jueves exitosos tuviste; el nivel 3 abre el roguelike.');
  });

  it('help <comando> resuelve alias y usa los textos breves de §9.3', () => {
    const text = (input: string) => runCommand(createInitialState(), input, fixed()).messages.join('\n');
    expect(text('ayuda comprar')).toBe('Comprá una mejora. Ejemplo: "comprar maquina". El costo sube 15% por unidad.');
    expect(text('help comprar')).toBe(text('ayuda comprar'));
    expect(text('ayuda lista mejoras')).toBe('Efecto, cantidad, costo y café/punto de cada mejora.');
    expect(text('ayuda reiniciar')).toBe('Borrá la partida y empezar de cero. Pide confirmación.');
    expect(text('ayuda mazmorras')).toBe('Mazmorras con estado y jefe.');
    expect(text('help donar')).toBe('Doná 100 café por +25% de CPS durante 90 s.');
    expect(text('help reparar')).toBe('Normalizá valores inválidos.');
    expect(text('ayuda story')).toBe('Diálogos desbloqueados; "historia N" lee uno.');
    expect(text('ayuda historia')).toBe(text('ayuda story'));
    expect(text('help xyz')).toContain('No conozco');
  });

  it('historia es alias de story y lista los capítulos desbloqueados', () => {
    const state = createInitialState();
    const spanish = runCommand(state, 'historia', fixed());
    const english = runCommand(state, 'story', fixed());
    expect(spanish.messages).toEqual(english.messages);
    expect(spanish.messages.join('\n')).toContain('GUION DESBLOQUEADO');
    expect(runCommand(state, 'story 1', fixed()).messages.join('\n')).toContain('Narrador:');
  });

  it('list sin argumento devuelve su propia ayuda', () => {
    expect(runCommand(createInitialState(), 'list', fixed()).messages).toEqual([
      'Efecto, cantidad, costo y café/punto de cada mejora.',
      'Logros desbloqueados.'
    ]);
  });

  it('credits imprime las líneas literales de §4.3 más la vuelta al juego', () => {
    const state = createInitialState();
    state.totalCoffee = 100000;
    state.defeatedBosses = state.bosses.map(boss => boss.name);
    expect(runCommand(state, 'credits', fixed()).messages).toEqual([
      "🏆 ANCLETO'S COFFEE WORLD",
      'Un juego sobre café, jefes y un jueves que no termina.',
      'Dirección general: Ancleto, el mejor CEO del mundo.',
      'Café: la Máquina Verde, el Sifón Japonés y 19 perros guardianes.',
      'Reparto: Damián (900% de aporte), Arganaraz (renuncia operística), Matías (CEO honorario), Lucía (sonrisa inquebrantable).',
      'Agradecimiento especial: a vos, que escribiste "work" cuatro mil veces.',
      'El café es un viaje sin fin. Nos vemos el jueves.',
      'Seguís en el juego: escribí "estado" o "ayuda" cuando quieras volver.'
    ]);
    expect(runCommand(state, 'creditos', fixed()).messages).toEqual(runCommand(state, 'credits', fixed()).messages);
  });

  it('credits bloqueado usa el texto literal de §4.3', () => {
    expect(runCommand(createInitialState(), 'credits', fixed()).messages).toEqual([
      'Los créditos se desbloquean al derrotar a los 6 jefes y llegar a 100.000 de café total.'
    ]);
  });

  it('reset confirm devuelve un solo mensaje (lo imprime el servicio)', () => {
    const out = runCommand(createInitialState(), 'reset confirm', fixed());
    expect(out.reset).toBe(true);
    expect(out.messages).toEqual([]);
  });

  it('status deriva el total de jefes y muestra el jefe pendiente con su mazmorra', () => {
    const state = createInitialState();
    state.bosses = state.bosses.slice(0, 3);
    state.totalCoffee = 3600;
    const text = runCommand(state, 'estado', fixed()).messages.join('\n');
    expect(text).toContain('Jefes derrotados: 0/3');
    expect(text).toContain('⚔️ Damián Rebelde te espera en Sala de Reuniones.');
    expect(text).toContain('Escribí: explorar sala de reuniones');
  });

  it('explore sin argumento lista todas las mazmorras con candado y acto', () => {
    const explore = runCommand(createInitialState(), 'explorar', fixed()).messages;
    expect(explore).toEqual(runCommand(createInitialState(), 'mazmorras', fixed()).messages);
    const text = explore.join('\n');
    expect(text).toContain('🔒 acto 2');
    expect(text).toContain('explorar oficina central');
  });

  it('unlockall desbloquea acto, mazmorras y mejoras sin romper el save', () => {
    const state = createInitialState();
    const out = runCommand(state, 'unlockall', { ...fixed(), devMode: true });
    expect(out.messages.join('\n')).toContain('Todo desbloqueado');
    expect(state.defeatedBosses).toHaveLength(5);
    for (const key of Object.keys(state.dungeonMaps)) {
      expect(runCommand(state, `explore ${key}`, fixed()).messages.join(' ')).not.toContain('se abre');
    }
    const pending = runCommand(state, 'jefe', fixed()).messages.join('\n');
    expect(pending).toContain('⚔️ Lucía Final te espera en Oficina Central.');
    // La compra sigue disponible en el acto abierto.
    state.coffee = 1000;
    expect(runCommand(state, 'comprar maquina', fixed()).messages.join(' ')).toContain('Compraste Máquina Verde');
    // El save sigue siendo válido.
    expect(deserializeState(serializeState(state)).defeatedBosses).toHaveLength(5);
  });
});

describe('Slice 2/3: ayuda por capas, catálogo y economía', () => {
  it('ayuda de un comando bloqueado agrega la condición de Próximamente', () => {
    const text = runCommand(createInitialState(), 'ayuda jueves', ctx()).messages.join('\n');
    expect(text).toContain('Activá o consultá el Feliz Jueves.');
    expect(text).toContain('🔒 Feliz Jueves');
  });

  it('comprar sin argumento usa separador de miles en el catálogo', () => {
    const text = runCommand(createInitialState(), 'comprar', ctx()).messages.join('\n');
    expect(text).toContain('1.000 café');
  });

  it('ayuda bendicion y emergencia muestran su condición propia', () => {
    const bendicion = runCommand(createInitialState(), 'ayuda bendicion', ctx()).messages.join('\n');
    expect(bendicion).toContain('🔒 Bendición y emergencia — dentro del Feliz Jueves.');
    expect(bendicion).not.toContain('🔒 Feliz Jueves');
    const emergencia = runCommand(createInitialState(), 'ayuda emergencia', ctx()).messages.join('\n');
    expect(emergencia).toContain('🔒 Bendición y emergencia');
  });

  it('ayuda guardar describe el checkpoint real y ayuda todo lista las descripciones cortas', () => {
    const save = runCommand(createInitialState(), 'ayuda guardar', ctx()).messages.join('\n');
    expect(save).toContain('checkpoint aparte del autoguardado');
    expect(save).toContain('cada 15 s');
    const full = runCommand(createInitialState(), 'ayuda todo', ctx()).messages.join('\n');
    expect(full).toContain('guardar (save) — Guardá un checkpoint del punto actual.');
    expect(full).toContain('cargar [auto|checkpoint] (load) — Recargá el checkpoint o el autoguardado.');
  });

  it('ECO-01 sin mejoras alcanzables elige la más barata y no promete mejor relación', () => {
    const state = createInitialState();
    state.coffee = 10;
    state.totalCoffee = 10;
    const out = runCommand(state, 'buy machine', ctx());
    const text = out.messages.join('\n');
    expect(text).toContain('Próxima compra');
    expect(text).toContain('Es la opción más barata para seguir');
    expect(text).not.toContain('Sigue siendo la mejor relación');
  });

  it('en Acto 2 la recomendación usa el gate del jefe (8.100)', () => {
    const state = createInitialState();
    state.totalCoffee = 9000;
    state.coffee = 1000;
    state.defeatedBosses.push('Damián Rebelde');
    const out = runCommand(state, 'buy machine', ctx());
    const text = out.messages.join('\n');
    expect(text).toContain('8.100');
    expect(text).not.toContain('3.000');
  });

  it('tras comprar la máquina recomienda la próxima mejora y el camino a 3.000', () => {
    const state = createInitialState();
    state.coffee = 100;
    state.totalCoffee = 100;
    const out = runCommand(state, 'buy machine', ctx());
    const text = out.messages.join('\n');
    expect(text).toContain('Próxima compra');
    expect(text).toContain('otra Máquina Verde');
    expect(text).toContain('3.000');
  });
});

describe('Iteración 1: typos, lista y recomendación', () => {
  it('wrok sugiere trabajar (work)', () => {
    const out = runCommand(createInitialState(), 'wrok', ctx());
    expect(out.messages.join(' ')).toContain('¿Quisiste decir "trabajar (work)"?');
  });

  it('lista mejoras explica ★ y café/punto', () => {
    const out = runCommand(createInitialState(), 'lista mejoras', ctx());
    expect(out.messages.join('\n')).toContain('★ = mejor café/punto · café/punto = costo por punto');
  });

  it('la recomendación muestra CPS actual → estimado', () => {
    const state = createInitialState();
    state.coffee = 100;
    state.totalCoffee = 100;
    const out = runCommand(state, 'buy machine', ctx());
    expect(out.messages.join('\n')).toContain('CPS:');
    expect(out.messages.join('\n')).toContain('→');
  });
});

describe('Iteración 1 addendum: onboarding y mazmorra', () => {
  it('acepta norte/sur/este/oeste sin "ir" dentro de la mazmorra', () => {
    const state = createInitialState();
    state.totalCoffee = 3600;
    runCommand(state, 'explore sala de reuniones', ctx());
    runCommand(state, 'este', ctx());
    expect(state.playerPos.x).toBe(3);
  });

  it('jefe sin jefe activo no agrega la línea de vida', () => {
    const state = createInitialState();
    state.totalCoffee = 3600;
    const out = runCommand(state, 'jefe', ctx()).messages.join('\n');
    expect(out).toContain('Damián Rebelde');
    expect(out).not.toContain('❤️ Vida');
  });

  it('pelear fuera de mazmorra usa el icono de mapa', () => {
    const out = runCommand(createInitialState(), 'pelear', ctx()).messages.join(' ');
    expect(out).toContain('🗺️');
    expect(out).not.toContain('⚔️');
  });

  it('Empezar acá menciona correo como ingreso temprano', () => {
    const out = runCommand(createInitialState(), 'help', ctx()).messages.join('\n');
    expect(out).toContain('correo');
    expect(out).toContain('desde 50 café cada 2 min');
  });
});

describe('Iteración 1 Review/QA: post-jefe en la mazmorra actual', () => {
  it('no muestra el próximo jefe mientras estás en la mazmorra que ya limpiaste', () => {
    const state = createInitialState();
    state.totalCoffee = 8100;
    state.defeatedBosses.push('Damián Rebelde');
    state.inDungeon = true;
    state.currentDungeonKey = 'salaReuniones';
    const out = runCommand(state, 'jefe', ctx()).messages.join('\n');
    expect(out).toContain('Jefe derrotado');
    expect(out).not.toContain('Estás dentro');
    expect(out).not.toContain('Crisis');
  });
});

describe('Iteración 1 QA: post-jefe sin saltar al próximo', () => {
  it('status y jefe no muestran el próximo jefe estando dentro de la mazmorra', () => {
    const state = createInitialState();
    state.totalCoffee = 8200;
    state.defeatedBosses.push('Damián Rebelde');
    state.inDungeon = true;
    state.currentDungeonKey = 'salaReuniones';

    const status = runCommand(state, 'status', ctx()).messages.join('\n');
    expect(status).toContain('Jefe derrotado');
    expect(status).not.toContain('Crisis de Arganaraz te espera');

    const boss = runCommand(state, 'jefe', ctx()).messages.join('\n');
    expect(boss).toContain('Jefe derrotado');
    expect(boss).not.toContain('Crisis');
  });
});

describe('Iteración 2 quick wins', () => {
  it('status en post-game apunta a la siguiente meta y no muestra Campaña completa', () => {
    const state = createInitialState();
    state.defeatedBosses = state.bosses.map(boss => boss.name);
    state.totalCoffee = 100000;
    const text = runCommand(state, 'status', ctx()).messages.join('\n');
    expect(text).toContain('Post-game · Jefes derrotados: 6/6');
    expect(text).toContain('⏰ Post-game: escribí "jueves"');
    expect(text).not.toContain('🎯 ');
    expect(text).not.toContain('Campaña completa');
  });

  it('status en Jueves activo usa el objetivo por modo, no Campaña completa', () => {
    const state = createInitialState();
    state.defeatedBosses = state.bosses.map(boss => boss.name);
    state.totalCoffee = 100000;
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.thursdayStats.totalThursdayTime = 1;
    state.buenFindePoints = 250;
    const text = runCommand(state, 'status', ctx()).messages.join('\n');
    expect(text).toContain('🥅 Jueves: sobreviví y juntá 250/1000 pts para el Finde (nivel 0 → 1)');
    expect(text).not.toContain('🎯 ');
    expect(text).not.toContain('Campaña completa');
  });

  it('status capea el nivel de Finde en 5 cuando el valor interno es 6', () => {
    const state = createInitialState();
    state.defeatedBosses = state.bosses.map(boss => boss.name);
    state.totalCoffee = 100000;
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.fridayLevel = 6;
    state.postGameCompleted = true;
    const text = runCommand(state, 'status', ctx()).messages.join('\n');
    expect(text).toContain('Nivel máximo (5) · Finde de exhibición');
    expect(text).not.toContain('Nivel 6');
    expect(text).not.toContain('Finde nivel 6');
  });

  it('status en Finde activo usa el objetivo por modo, no Campaña completa', () => {
    const state = createInitialState();
    state.defeatedBosses = state.bosses.map(boss => boss.name);
    state.totalCoffee = 100000;
    state.thursdayModeUnlocked = true;
    state.fridayUnlocked = true;
    state.fridayLevel = 2;
    state.fridayEndTime = Date.now() + 90000;
    const text = runCommand(state, 'status', ctx()).messages.join('\n');
    expect(text).toContain('🍹 Finde ×3 CPS');
    expect(text).not.toContain('🎯 ');
    expect(text).not.toContain('Campaña completa');
  });

  it('jefe en post-game dice que no quedan jefes y apunta al objetivo de post-game', () => {
    const state = createInitialState();
    state.defeatedBosses = state.bosses.map(boss => boss.name);
    state.totalCoffee = 70000;
    const text = runCommand(state, 'jefe', ctx()).messages.join('\n');
    expect(text).toContain('No quedan jefes');
    expect(text).toContain('100.000');
    expect(text).toContain('Feliz Jueves');
    expect(text).not.toContain('Campaña completa');
  });

  it('jefe sin jefe activo muestra el próximo jefe y cuánto falta', () => {
    const text = runCommand(createInitialState(), 'jefe', ctx()).messages.join('\n');
    expect(text).toContain('Próximo jefe: Damián Rebelde');
    expect(text).toContain('3.000');
    expect(text).toContain('te faltan');
    expect(text).not.toContain('No hay jefe activo');
  });

  it('jefe pendiente muestra un riesgo estimado', () => {
    const state = createInitialState();
    state.totalCoffee = 3000;
    const text = runCommand(state, 'jefe', ctx()).messages.join('\n');
    expect(text).toContain('Riesgo');
  });

  it('mazmorras marca el jefe y cuánto falta', () => {
    const text = runCommand(createInitialState(), 'dungeons', ctx()).messages.join('\n');
    expect(text).toContain('jefe a 3.000');
  });

  it('lista mejoras agrupa y marca combate', () => {
    const initial = runCommand(createInitialState(), 'lista mejoras', ctx()).messages.join('\n');
    expect(initial).toContain('Próxima:');
    expect(initial).toContain('[combate]');

    const withCoffee = createInitialState();
    withCoffee.coffee = 10;
    expect(runCommand(withCoffee, 'lista mejoras', ctx()).messages.join('\n')).toContain('Alcanza ahora:');

    const closed = createInitialState();
    closed.totalCoffee = 4000;
    expect(runCommand(closed, 'lista mejoras', ctx()).messages.join('\n')).toContain('Bloqueada por acto:');
  });

  it('en post-game compra mejoras y no reclama a Lucía como pendiente', () => {
    const state = createInitialState();
    state.defeatedBosses = state.bosses.map(boss => boss.name);
    state.totalCoffee = 100000;
    state.coffee = 1e9;

    const list = runCommand(state, 'lista mejoras', ctx()).messages.join('\n');
    expect(list).not.toContain('Bloqueada por acto:');

    const buy = runCommand(state, 'comprar filtros', ctx());
    const text = buy.messages.join('\n');
    expect(text).toContain('Compraste Filtros SQL');
    expect(text).not.toContain('derrotá a Lucía');
    expect(state.upgrades.upgrade9.owned).toBe(1);
  });

  it('la recomendación suma la mejor mejora de combate, no la máquina', () => {
    const state = createInitialState();
    state.totalCoffee = 3000;
    state.coffee = 2000;
    const text = runCommand(state, 'buy machine', ctx()).messages.join('\n');
    expect(text).toContain('⚔️ Para Damián Rebelde: Perros Guardianes');
    expect(text).not.toContain('⚔️ Para Damián Rebelde: Máquina Verde');
  });
});

describe('Iteración 2 QA: nombres completos de mejoras', () => {
  it('compra con tildes/ü normalizadas', () => {
    const state = createInitialState();
    state.coffee = 1e9;

    runCommand(state, 'comprar lista de verguenza', ctx());
    expect(state.upgrades.upgrade6.owned).toBe(1);

    runCommand(state, 'comprar sifon japones', ctx());
    expect(state.upgrades.upgrade8.owned).toBe(1);

    runCommand(state, 'comprar cafe colombiano', ctx());
    expect(state.upgrades.upgrade4.owned).toBe(1);
  });

  it('la sugerencia devuelve un comando que compra', () => {
    const state = createInitialState();
    state.coffee = 1e9;
    const typo = runCommand(state, 'comprar sifon japone', ctx()).messages.join(' ');
    expect(typo).toContain('sifon japones');
    runCommand(state, 'comprar sifon japones', ctx());
    expect(state.upgrades.upgrade8.owned).toBe(1);
  });
});

describe('Iteración 2 Playtest: HUD, historia y pelear', () => {
  it('status usa el progreso hacia el spawnAt', () => {
    const state = createInitialState();
    state.totalCoffee = 1500;
    const text = runCommand(state, 'status', ctx()).messages.join('\n');
    expect(text).toContain('Progreso al jefe: 50%');
  });

  it('status muestra CPS efectivo y la donación activa', () => {
    const state = createInitialState();
    state.cps = 20;
    state.donateEndTime = 60000;
    const text = runCommand(state, 'status', { ...ctx(), now: 30000 }).messages.join('\n');
    expect(text).toContain('CPS efectivo: 25 (base 20, Donación ×1,25)');
    expect(text).toContain('☕ Donación activa: +25% CPS (30s restantes)');
  });

  it('historia no mezcla los avisos de sistema del jefe', () => {
    const state = createInitialState();
    state.currentDialogueIndex = DIALOGUES.length - 1;
    const list = runCommand(state, 'historia', ctx()).messages.join('\n');
    expect(list).not.toContain('Boss del Acto');
    const one = runCommand(state, 'historia 1', ctx()).messages.join('\n');
    expect(one).toContain('Narrador:');
    expect(one).not.toContain('Narrador: Sistema');
  });

  it('pelear tras la victoria pide salir', () => {
    const state = createInitialState();
    state.totalCoffee = 3000;
    state.defeatedBosses.push('Damián Rebelde');
    state.inDungeon = true;
    state.currentDungeonKey = 'salaReuniones';
    const out = runCommand(state, 'pelear', ctx());
    expect(out.messages.join(' ')).toContain('El jefe ya cayó');
  });
});

describe('Iteración 2 Playtest: display-only de Esbirro', () => {
  it('la UI muestra Esbirro de Lucía sin cambiar el ID interno', () => {
    const state = createInitialState();
    state.totalCoffee = 17100;
    state.defeatedBosses = ['Damián Rebelde', 'Crisis de Arganaraz'];
    const text = runCommand(state, 'jefe', ctx()).messages.join('\n');
    expect(text).toContain('Esbirro de Lucía');
    expect(text).not.toContain('Minion de Lucía');
    expect(state.bosses.some(boss => boss.name === 'Minion de Lucía')).toBe(true);
  });
});

describe('Iteración 2 Design: riesgo real del jefe', () => {
  it('muestra riesgo con vida del jefe y contraataque', () => {
    const state = createInitialState();
    state.totalCoffee = 3000;
    state.currentBoss = { ...state.bosses[0], health: 50 };
    const text = runCommand(state, 'boss', ctx()).messages.join('\n');
    expect(text).toContain('Riesgo');
    expect(text).toContain('te mata en ~');
    expect(text).toContain('necesitás ~');
  });
});

describe('Fase 5: riesgo del jefe con constantes de contraataque', () => {
  it('deriva el contraataque de BOSS_COUNTER_BASE + BOSS_COUNTER_PER_ACT × acto', () => {
    const state = createInitialState();
    state.defeatedBosses = INITIAL_BOSSES.slice(0, 4).map(boss => boss.name);
    state.totalCoffee = INITIAL_BOSSES[4].spawnAt;
    const counter = BOSS_COUNTER_BASE + BOSS_COUNTER_PER_ACT * INITIAL_BOSSES[4].act;
    const turnsToDie = Math.ceil(state.playerHealth / counter);
    const text = runCommand(state, 'jefe', ctx()).messages.join('\n');
    expect(text).toContain('Riesgo');
    expect(text).toContain(`te mata en ~${turnsToDie}`);
  });
});

describe('Iteración 2 Design: CPS exacto en status', () => {
  it('muestra 8,75 con base 7 y donación', () => {
    const state = createInitialState();
    state.cps = 7;
    state.donateEndTime = 60000;
    const text = runCommand(state, 'status', { ...ctx(), now: 30000 }).messages.join('\n');
    expect(text).toContain('CPS efectivo: 8,75 (base 7, Donación ×1,25)');
  });
});

describe('Fase 4: pulido O21 (roguelike, cooldowns y créditos)', () => {
  const fixed = () => ({ devMode: false, now: 1000000, random: () => 1 });

  it('O21: la ayuda del roguelike y la apertura muestran endrun', () => {
    const state = createInitialState();
    state.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    const help = runCommand(state, 'ayuda rogue', fixed()).messages.join('\n');
    expect(help).toContain('"risk"');
    expect(help).toContain('"safe"');
    expect(help).toContain('"endrun"');

    const opening = runCommand(state, 'rogue', fixed()).messages.join('\n');
    expect(opening).toContain('endrun');
  });

  it('O21: la ayuda del jueves lista las acciones clave', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    const text = runCommand(state, 'ayuda jueves', fixed()).messages.join('\n');
    expect(text).toContain('bendicion');
    expect(text).toContain('emergencia');
    expect(text).toContain('rogue');
  });

  it('O21: el cooldown del roguelike se muestra en mm:ss', () => {
    const state = createInitialState();
    state.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    state.roguelikeCooldownUntil = 1000000 + 125000;
    const out = runCommand(state, 'rogue', fixed()).messages.join('\n');
    expect(out).toContain('disponible en 02:05');
  });

  it('O21: el cooldown de emergencia se muestra en mm:ss', () => {
    const state = createInitialState();
    state.thursdayModeUnlocked = true;
    state.thursdayTime = 32400;
    state.favorOficina = 40;
    state.emergencyCooldownUntil = 1000000 + 125000;
    const out = runCommand(state, 'emergency', fixed()).messages.join('\n');
    expect(out).toContain('enfriamiento: 02:05');
  });

  it('O21: tras los créditos se puede seguir jugando', () => {
    const state = createInitialState();
    state.totalCoffee = 100000;
    state.defeatedBosses = state.bosses.map(boss => boss.name);
    const credits = runCommand(state, 'credits', fixed()).messages;
    expect(credits[credits.length - 1]).toContain('volver');
    const after = runCommand(state, 'estado', fixed());
    expect(after.messages.join('\n')).toContain('Café disponible');
  });
});

describe('Fase 4 ronda 2: cooldowns y ayuda de safe', () => {
  const fixed = () => ({ devMode: false, now: 1000000, random: () => 1 });

  it('O21: el cooldown del correo se muestra en mm:ss', () => {
    const state = createInitialState();
    state.lastMailTime = 1000000 - 55000; // quedan 65 s
    const out = runCommand(state, 'mail', fixed()).messages.join('\n');
    expect(out).toContain('Correo disponible en 01:05');
    expect(out).not.toContain('65s');
  });

  it('O21: el cooldown de la donación se muestra en mm:ss', () => {
    const state = createInitialState();
    state.lastDonateTime = 1000000 - 235000; // quedan 65 s
    const out = runCommand(state, 'donate', fixed()).messages.join('\n');
    expect(out).toContain('Donación disponible en 01:05');
    expect(out).not.toContain('65s');
  });

  it('O21: la ayuda de safe refleja la excepción +10 de Reserva', () => {
    const state = createInitialState();
    state.fridayLevel = ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
    const text = runCommand(state, 'ayuda safe', fixed()).messages.join('\n');
    expect(text).toContain('Cobrar el favor');
    expect(text).toContain('+10 de Reserva');
  });
});
