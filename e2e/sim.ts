/**
 * Simulador headless de una partida completa de Coffee World.
 *
 * No mockea reglas: usa el motor puro real (`game-engine.ts`) y el parser real
 * (`commands.ts`) exactamente como los usa la UI (`game-engine.service.ts`).
 * Solo controla dos cosas que en producción vienen del entorno:
 *   - el reloj (reloj simulado, 1 tick = 1 s) y
 *   - `Math.random` (semilla fija) para que la partida sea reproducible.
 *
 * El objetivo es que este archivo sea el "bot" de QA: recorre la partida como
 * un jugador (work, buy, explore, go, fight, jueves, rogue) y devuelve un
 * reporte numérico que el spec convierte en veredicto.
 *
 * Reglas de diseño del harness:
 *   - Las aserciones del spec se hacen sobre ESTADO (campos del motor), nunca
 *     sobre copy, para no atarse a los textos que Design todavía cambia.
 *   - La persistencia se prueba con `serializeState`/`deserializeState` reales,
 *     no con los flags `save`/`load`.
 */
import {
  GameState,
  createInitialState,
  produceCoffee,
  checkAchievements,
  checkThursdayUnlock,
  getLatestDialogueIndex,
  tickThursday,
  endFriday,
  isBossAvailable,
  getPendingBoss,
  getUpgradeCost,
  getCurrentAct,
  getRequiredFridayPoints,
  serializeState,
  deserializeState,
} from '../angular-app/src/app/game-engine/game-engine';
import { runCommand, CommandResult } from '../angular-app/src/app/game-engine/commands';
import {
  Boss,
  DIALOGUES,
  DUNGEON_ALIASES,
  UPGRADE_ALIASES,
  actByNumber,
  createDungeons,
} from '../angular-app/src/app/game-engine/content';

/**
 * `hasSave` todavía no existe en `CommandContext` de develop: Dev lo agrega en
 * `fix/engine-p0` (G-P1-6). Se tipa opcional para que el harness compile antes y
 * después del merge; el motor viejo simplemente lo ignora.
 */
type SimContext = Parameters<typeof runCommand>[2] & { hasSave?: () => boolean };

/** Campos que el motor agrega con G-P0-3; opcionales hasta que se mergee. */
interface RoguelikeFields {
  roguelikeWins?: number;
  roguelikeDefeats?: number;
  roguelikeRetired?: number;
  roguelikeEventIndex?: number;
  roguelikeResource?: number;
  roguelikeCooldownUntil?: number;
}

type StateWithRoguelike = GameState & RoguelikeFields;

// ── Tipos del reporte ─────────────────────────────────────────────────
export interface BossCheckpoint {
  boss: string;
  act: number;
  reached: boolean;
  defeated: boolean;
  simSeconds: number;
  hits: number;
  totalCoffeeAtSpawn: number;
  charisma: number;
  coffeeStrength: number;
  bossHealthAtFirstHit: number;
  reward: number;
}

export interface ThursdayCheckpoint {
  cycle: number;
  unlockedFriday: boolean;
  fridayLevel: number;
  pointsAtStart: number;
  pointsAtEnd: number;
  required: number;
  events: number;
  simSeconds: number;
  postGameAfter: boolean;
}

export interface ProbeResult {
  probe: string;
  command: string;
  messages: string[];
}

export interface RogueRunReport {
  accepted: boolean;
  activeAfterEnter: boolean;
  runsAfterEnter: number;
  bonusBefore: number;
  bonusAfterEnter: number;
  eventsPlayed: number;
  eventIndex: number;
  autoClosed: boolean;
  wins: number;
  bonusAfter: number;
  /** 10 × (entrar + endrun): el bonus no debe moverse (anti-farmeo G-P0-3). */
  farmWins: number;
  farmBonus: number;
}

export interface FullRunReport {
  seed: number;
  totalSimSeconds: number;
  commands: Record<string, number>;
  bosses: BossCheckpoint[];
  thursdayUnlockedAt: number | null;
  thursdays: ThursdayCheckpoint[];
  fridayCycles: number;
  postGameCompleted: boolean;
  rogueRun: RogueRunReport;
  credits: { messages: string[]; lineCount: number };
  final: {
    coffee: number;
    totalCoffee: number;
    cps: number;
    charisma: number;
    coffeeStrength: number;
    bosses: number;
    bossCount: number;
    act: number;
    achievements: number;
    achievementKeys: string[];
    thursdayUnlocked: boolean;
    fridayLevel: number;
    postGameCompleted: boolean;
    nonFiniteFields: string[];
  };
  probes: ProbeResult[];
}

// ── Utilidades ────────────────────────────────────────────────────────
const START_WALL_CLOCK = Date.parse('2026-12-01T09:00:00Z');
const MAX_SIM_SECONDS = 2_000_000; // techo de seguridad (≈23 días simulados)

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIRECTIONS: Array<[string, number, number]> = [
  ['north', 0, -1],
  ['south', 0, 1],
  ['east', 1, 0],
  ['west', -1, 0],
];

interface Pos {
  x: number;
  y: number;
}

function pathTo(map: string[][], from: Pos, to: Pos): Pos[] {
  if (from.x === to.x && from.y === to.y) return [from];
  const key = (p: Pos) => `${p.x},${p.y}`;
  const queue: Pos[] = [from];
  const prev = new Map<string, Pos>();
  const seen = new Set<string>([key(from)]);
  while (queue.length) {
    const current = queue.shift() as Pos;
    if (current.x === to.x && current.y === to.y) {
      const path: Pos[] = [];
      let node: Pos | undefined = current;
      while (node) {
        path.unshift(node);
        node = prev.get(key(node));
      }
      return path;
    }
    for (const [, dx, dy] of DIRECTIONS) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (ny < 0 || ny >= map.length || nx < 0 || nx >= map[0].length) continue;
      if (map[ny][nx] === '#') continue;
      const k = `${nx},${ny}`;
      if (seen.has(k)) continue;
      seen.add(k);
      prev.set(k, current);
      queue.push({ x: nx, y: ny });
    }
  }
  return [];
}

function firstAlias(table: Record<string, string>, value: string): string {
  const found = Object.keys(table).find((alias) => table[alias] === value);
  return found ?? value;
}

function has(messages: string[], needle: string): boolean {
  return messages.some((message) => message.includes(needle));
}

function rogueFields(state: GameState): RoguelikeFields {
  return state as StateWithRoguelike;
}

// ── Simulador ─────────────────────────────────────────────────────────
export class CoffeeWorldSim {
  /** Mutable: `load` reemplaza el estado igual que `GameStateService.setState`. */
  state: GameState;
  readonly log: string[] = [];
  readonly commands: Record<string, number> = {};
  readonly probes: ProbeResult[] = [];
  readonly historyEntries: string[] = [];
  now = START_WALL_CLOCK;
  elapsedSeconds = 0;
  /** Fuerza `random() = 1` para que no se disparen eventos del jueves. */
  disableThursdayEvents = false;

  private readonly rng: () => number;
  private readonly previousDateNow: typeof Date.now;
  private todos: string[] = [];
  private lastAct = 1;
  private lastBossName: string | null = null;
  /** Espejo del localStorage de la UI: solo se llena cuando un comando pide save. */
  private saveSlot: string | null = null;

  constructor(readonly seed = 20261201) {
    this.rng = mulberry32(seed);
    this.state = createInitialState();
    this.lastAct = getCurrentAct(this.state);
    this.lastBossName = getPendingBoss(this.state)?.name ?? null;
    // La UI llama Date.now() para timers de estado (p. ej. unlockFriday). Se
    // reemplaza por el reloj simulado para que la partida sea determinista.
    this.previousDateNow = Date.now;
    Date.now = () => this.now;
  }

  /** Restaura `Date.now`. Obligatorio en `finally` (ver `runFullGame`). */
  dispose(): void {
    Date.now = this.previousDateNow;
  }

  /** Ejecuta un comando real del parser y devuelve el resultado completo. */
  cmdResult(line: string): CommandResult {
    const action = line.split(/\s+/)[0];
    this.commands[action] = (this.commands[action] ?? 0) + 1;
    this.todos.push(`> ${line}`);
    this.historyEntries.push(line);
    const ctx: SimContext = {
      devMode: false,
      now: this.now,
      random: this.rng,
      hasSave: () => this.saveSlot !== null,
      history: this.historyEntries,
    };
    const result = runCommand(this.state, line, ctx);
    // Mismos efectos que `GameEngineService.applyResult`.
    if (result.save) this.saveSlot = serializeState(this.state);
    if (result.load && this.saveSlot) this.state = deserializeState(this.saveSlot);
    this.log.push(...this.todos, ...result.messages);
    this.todos = [];
    return result;
  }

  /** Igual que `cmdResult` pero devuelve solo los mensajes. */
  cmd(line: string): string[] {
    return this.cmdResult(line).messages;
  }

  hasSavedGame(): boolean {
    return this.saveSlot !== null;
  }

  /** Simula `load` sobre un slot arbitrario (para pruebas de migración). */
  loadFrom(json: string): void {
    this.state = deserializeState(json);
  }

  /** Un tick del loop de la UI (1 s): producción, jueves, narrativa, logros. */
  tick(seconds = 1): string[] {
    const messages: string[] = [];
    for (let i = 0; i < seconds; i++) {
      this.now += 1000;
      this.elapsedSeconds += 1;
      produceCoffee(this.state, this.now);
      if (this.state.thursdayModeUnlocked) {
        messages.push(...tickThursday(this.state, this.disableThursdayEvents ? () => 1 : this.rng));
      }
      if (this.state.fridayUnlocked && this.state.fridayEndTime > 0 && this.now >= this.state.fridayEndTime) {
        messages.push(...endFriday(this.state));
      }
      messages.push(...checkAchievements(this.state));
      messages.push(...checkThursdayUnlock(this.state));
      const previousDialogue = this.state.currentDialogueIndex;
      this.state.currentDialogueIndex = getLatestDialogueIndex(this.state);
      if (this.state.currentDialogueIndex > previousDialogue) {
        const dialogue = DIALOGUES[this.state.currentDialogueIndex];
        messages.push(`📧 Nueva historia: "${dialogue.title}" (${dialogue.narrator}).`);
        // Igual que el servicio: el guion completo se imprime (G-P0-4).
        messages.push(...dialogue.message.split('\n'));
      }
      const act = getCurrentAct(this.state);
      if (act > this.lastAct) {
        messages.push(`🎬 Acto ${act}: ${actByNumber(act).name}`);
        this.lastAct = act;
      }
      const pendingBoss = getPendingBoss(this.state);
      if (pendingBoss && pendingBoss.name !== this.lastBossName) {
        messages.push(`⚔️ ¡${pendingBoss.name} espera en ${pendingBoss.dungeon}!`);
        this.lastBossName = pendingBoss.name;
      }
    }
    if (messages.length) this.log.push(...messages);
    return messages;
  }

  // ── Compras ────────────────────────────────────────────────────────
  buyAllAffordable(): number {
    const order = ['upgrade1', 'upgrade2', 'upgrade4', 'upgrade3', 'upgrade5', 'upgrade8', 'upgrade9', 'upgrade6', 'upgrade7', 'upgrade10'];
    let bought = 0;
    let buying = true;
    while (buying) {
      buying = false;
      for (const key of order) {
        const upgrade = this.state.upgrades[key];
        if (!upgrade) continue;
        if (this.state.coffee < getUpgradeCost(upgrade)) continue;
        const messages = this.cmd(`buy ${firstAlias(UPGRADE_ALIASES, key)}`);
        if (has(messages, 'Compraste')) {
          bought += 1;
          buying = true;
        }
      }
    }
    return bought;
  }

  workIfReady(): boolean {
    if (this.now - this.state.lastWorkTime < 5000) return false;
    const messages = this.cmd('work');
    return has(messages, 'Ganaste');
  }

  // ── Bosses ─────────────────────────────────────────────────────────
  /** Espera a que el boss esté disponible, comprando y trabajando como un jugador. */
  playUntilBossAvailable(boss: Boss, maxSeconds = MAX_SIM_SECONDS): boolean {
    for (let i = 0; i < maxSeconds; i++) {
      if (isBossAvailable(this.state, this.state.bosses.find((b) => b.name === boss.name) ?? boss)) return true;
      if (this.buyAllAffordable() > 0) continue;
      if (this.workIfReady()) continue;
      this.tick(1);
    }
    return false;
  }

  /** Entra a la dungeon, camina hasta la casilla `B` y devuelve si encontró al boss. */
  walkToBoss(boss: Boss): boolean {
    const dkey = boss.dungeon;
    const dungeons = createDungeons();
    const dungeon = dungeons[dkey];
    this.cmd(`explore ${firstAlias(DUNGEON_ALIASES, dkey)}`);
    const map = this.state.dungeonMaps[dkey] ?? dungeon.map;
    const path = pathTo(map, this.state.playerPos, dungeon.boss);
    for (let i = 1; i < path.length; i++) {
      const dx = path[i].x - path[i - 1].x;
      const dy = path[i].y - path[i - 1].y;
      const dir = DIRECTIONS.find(([, ddx, ddy]) => ddx === dx && ddy === dy);
      if (dir) this.cmd(`go ${dir[0]}`);
    }
    return this.state.currentBoss !== null;
  }

  /** Pelea contra el boss activo hasta derrotarlo. Devuelve los golpes usados. */
  fightBossUntilDefeated(boss: Boss, maxHits = 2000): number {
    let hits = 0;
    while (!this.state.defeatedBosses.includes(boss.name) && hits < maxHits) {
      const messages = this.cmd('fight');
      if (has(messages, 'Espera')) {
        this.tick(1);
        continue;
      }
      hits += 1;
      this.tick(2); // cooldown de boss = 2 s
    }
    return hits;
  }

  /** Entra, navega y mata al boss. */
  defeatBoss(boss: Boss): BossCheckpoint {
    const before = {
      simSeconds: this.elapsedSeconds,
      totalCoffee: this.state.totalCoffee,
      charisma: this.state.charisma,
      coffeeStrength: this.state.coffeeStrength,
    };
    const dkey = boss.dungeon;

    const reached = this.walkToBoss(boss);
    let healthAtFirstHit = this.state.currentBoss?.health ?? -1;
    let hits = 0;
    while (!this.state.defeatedBosses.includes(boss.name) && hits < 2000) {
      const messages = this.cmd('fight');
      if (has(messages, 'Espera')) {
        this.tick(1);
        continue;
      }
      if (hits === 0) healthAtFirstHit = this.state.bosses.find((b) => b.name === boss.name)?.health ?? -1;
      hits += 1;
      this.tick(2);
    }
    const defeated = this.state.defeatedBosses.includes(boss.name);
    this.cmd('exit');

    return {
      boss: boss.name,
      act: boss.act,
      reached,
      defeated,
      simSeconds: this.elapsedSeconds - before.simSeconds,
      hits,
      totalCoffeeAtSpawn: Math.floor(before.totalCoffee),
      charisma: before.charisma,
      coffeeStrength: before.coffeeStrength,
      bossHealthAtFirstHit: healthAtFirstHit,
      reward: boss.reward,
    };
  }

  // ── Jueves / Finde ─────────────────────────────────────────────────
  playThursdayCycle(cycle: number): ThursdayCheckpoint {
    const pointsAtStart = this.state.buenFindePoints;
    const required = getRequiredFridayPoints(this.state);
    const eventsBefore = this.totalEvents();
    const secondsBefore = this.elapsedSeconds;
    let unlockedFriday = false;

    for (let i = 0; i < 86400; i++) {
      const messages = this.tick(1);
      if (has(messages, 'BUEN FINDE DESBLOQUEADO')) {
        unlockedFriday = true;
        break;
      }
      // Cierre fallido (§2.3): "Se terminó el jueves…"; compat con el copy viejo.
      if (has(messages, 'Se terminó el jueves') || has(messages, 'Nuevo jueves')) break;
    }

    return {
      cycle,
      unlockedFriday,
      fridayLevel: this.state.fridayLevel,
      pointsAtStart,
      pointsAtEnd: this.state.buenFindePoints,
      required,
      events: this.totalEvents() - eventsBefore,
      simSeconds: this.elapsedSeconds - secondsBefore,
      postGameAfter: this.state.postGameCompleted,
    };
  }

  /** Corre el Finde completo (10 min) para verificar el cierre y el multiplicador x3. */
  playFriday(): void {
    if (!this.state.fridayUnlocked) return;
    for (let i = 0; i < 7300; i++) {
      this.tick(1);
      if (!this.state.fridayUnlocked) return;
    }
  }

  totalEvents(): number {
    return Object.values(this.state.thursdayStats.eventsEncountered).reduce((a, b) => a + b, 0);
  }

  // ── Roguelike (estado, sin acoplarse al copy) ──────────────────────
  playRogueRun(events = 5): RogueRunReport {
    const bonusBefore = this.state.persistentBonuses.cps;

    this.cmdResult('rogue');
    const accepted = this.state.roguelikeModeActive;
    const activeAfterEnter = this.state.roguelikeModeActive;
    const runsAfterEnter = this.state.roguelikeRuns;
    const bonusAfterEnter = this.state.persistentBonuses.cps;

    let eventsPlayed = 0;
    if (accepted) {
      // Camino seguro del design: 5 × safe cierra con Reserva > 0 (victoria).
      for (let i = 0; i < events; i++) {
        this.cmd('safe');
        eventsPlayed += 1;
        if (!this.state.roguelikeModeActive) break; // se cierra solo en el evento 5
      }
    }

    const fieldsAfter = rogueFields(this.state);
    const autoClosed = activeAfterEnter && !this.state.roguelikeModeActive;
    if (this.state.roguelikeModeActive) {
      // Motor viejo (stub): cerrar para no dejar la run abierta.
      this.cmd('endrun');
    }
    const bonusAfter = this.state.persistentBonuses.cps;
    const wins = fieldsAfter.roguelikeWins ?? 0;

    // Anti-farmeo: 10 × (entrar + retirarse) no debe mover wins ni el bonus.
    if (accepted) {
      for (let i = 0; i < 10; i++) {
        this.cmd('rogue');
        this.cmd('endrun');
      }
    }
    const farmFields = rogueFields(this.state);
    const farmWins = farmFields.roguelikeWins ?? 0;
    const farmBonus = this.state.persistentBonuses.cps;

    return {
      accepted,
      activeAfterEnter,
      runsAfterEnter,
      bonusBefore,
      bonusAfterEnter,
      eventsPlayed,
      eventIndex: fieldsAfter.roguelikeEventIndex ?? 0,
      autoClosed,
      wins,
      bonusAfter,
      farmWins,
      farmBonus,
    };
  }

  /** Snapshot del daño acumulado del boss (para pruebas de persistencia). */
  bossHealth(bossName: string): number | null {
    const boss = this.state.bosses.find((b) => b.name === bossName);
    return boss ? boss.health : null;
  }

  probe(command: string, probe: string): void {
    const messages = this.cmd(command);
    this.probes.push({ probe, command, messages });
  }

  // ── Diagnóstico ────────────────────────────────────────────────────
  nonFiniteFields(): string[] {
    const bad: string[] = [];
    const walk = (value: unknown, path: string) => {
      if (typeof value === 'number') {
        if (!Number.isFinite(value)) bad.push(path);
        return;
      }
      if (Array.isArray(value)) {
        value.forEach((item, index) => walk(item, `${path}[${index}]`));
        return;
      }
      if (value && typeof value === 'object') {
        for (const [key, child] of Object.entries(value)) walk(child, `${path}.${key}`);
      }
    };
    walk(this.state, 'state');
    return bad;
  }
}

// ── Partida completa ─────────────────────────────────────────────────
export function runFullGame(seed = 20261201): FullRunReport {
  const sim = new CoffeeWorldSim(seed);
  try {
    // Fase 0 — primer arranque
    sim.cmd('help');
    sim.cmd('status');

    // Fase 1 — primer work y primera compra (lo mínimo para que exista CPS)
    sim.workIfReady();
    sim.workIfReady();
    sim.buyAllAffordable();
    sim.cmd('status');

    // Fase 2 — bosses 1..6
    const bosses: BossCheckpoint[] = [];
    for (const boss of [...sim.state.bosses]) {
      const available = sim.playUntilBossAvailable(boss);
      if (!available) {
        bosses.push({
          boss: boss.name,
          act: boss.act,
          reached: false,
          defeated: false,
          simSeconds: sim.elapsedSeconds,
          hits: 0,
          totalCoffeeAtSpawn: Math.floor(sim.state.totalCoffee),
          charisma: sim.state.charisma,
          coffeeStrength: sim.state.coffeeStrength,
          bossHealthAtFirstHit: -1,
          reward: boss.reward,
        });
        break;
      }
      bosses.push(sim.defeatBoss(boss));
    }

    // Fase 3 — desbloqueo del Feliz Jueves (historia + 100.000 café total)
    let thursdayUnlockedAt: number | null = null;
    if (sim.state.defeatedBosses.length >= sim.state.bosses.length) {
      for (let i = 0; i < MAX_SIM_SECONDS; i++) {
        if (sim.state.thursdayModeUnlocked) {
          thursdayUnlockedAt = sim.elapsedSeconds;
          break;
        }
        if (sim.buyAllAffordable() > 0) continue;
        if (sim.workIfReady()) continue;
        sim.tick(1);
      }
    }

    const creditsMessages = sim.cmd('credits');

    // Fase 4 — Feliz Jueves completo hasta desbloquear el post-game
    const thursdays: ThursdayCheckpoint[] = [];
    let fridayCycles = 0;
    if (sim.state.thursdayModeUnlocked) {
      sim.cmd('jueves');
      for (let cycle = 1; cycle <= 10 && !sim.state.postGameCompleted; cycle++) {
        const checkpoint = sim.playThursdayCycle(cycle);
        thursdays.push(checkpoint);
        if (checkpoint.unlockedFriday) {
          fridayCycles += 1;
          sim.playFriday();
        }
        if (!sim.state.postGameCompleted) sim.cmd('jueves');
      }
    }

    // Fase 5 — roguelike
    const rogueRun = sim.playRogueRun();
    sim.cmd('credits');

    return {
      seed,
      totalSimSeconds: sim.elapsedSeconds,
      commands: sim.commands,
      bosses,
      thursdayUnlockedAt,
      thursdays,
      fridayCycles,
      postGameCompleted: sim.state.postGameCompleted,
      rogueRun,
      credits: { messages: creditsMessages, lineCount: creditsMessages.length },
      final: {
        coffee: Math.floor(sim.state.coffee),
        totalCoffee: Math.floor(sim.state.totalCoffee),
        cps: Math.floor(sim.state.cps),
        charisma: sim.state.charisma,
        coffeeStrength: sim.state.coffeeStrength,
        bosses: sim.state.defeatedBosses.length,
        bossCount: sim.state.bosses.length,
        act: getCurrentAct(sim.state),
        achievements: sim.state.achievements.length,
        achievementKeys: [...sim.state.achievements],
        thursdayUnlocked: sim.state.thursdayModeUnlocked,
        fridayLevel: sim.state.fridayLevel,
        postGameCompleted: sim.state.postGameCompleted,
        nonFiniteFields: sim.nonFiniteFields(),
      },
      probes: sim.probes,
    };
  } finally {
    sim.dispose();
  }
}
