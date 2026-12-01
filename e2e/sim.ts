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
} from '../angular-app/src/app/game-engine/game-engine';
import { runCommand } from '../angular-app/src/app/game-engine/commands';
import {
  Boss,
  DIALOGUES,
  DUNGEON_ALIASES,
  UPGRADE_ALIASES,
  actByNumber,
  createDungeons,
} from '../angular-app/src/app/game-engine/content';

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

export interface FullRunReport {
  seed: number;
  totalSimSeconds: number;
  commands: Record<string, number>;
  bosses: BossCheckpoint[];
  thursdayUnlockedAt: number | null;
  thursdays: ThursdayCheckpoint[];
  fridayCycles: number;
  postGameCompleted: boolean;
  rogueAccepted: boolean;
  rogueRun: {
    started: boolean;
    events: number;
    coffeeBefore: number;
    coffeeAfter: number;
    bonusBefore: number;
    bonusAfter: number;
    completed: boolean;
  };
  credits: { available: boolean; messages: string[] };
  final: {
    coffee: number;
    totalCoffee: number;
    cps: number;
    charisma: number;
    coffeeStrength: number;
    bosses: number;
    act: number;
    achievements: number;
    thursdayUnlocked: boolean;
    fridayLevel: number;
    postGameCompleted: boolean;
    nonFiniteFields: string[];
  };
  probes: ProbeResult[];
}

// ── Utilidades ────────────────────────────────────────────────────────
const START_WALL_CLOCK = Date.parse('2026-12-01T09:00:00Z'); // martes 09:00 local-ish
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

// ── Simulador ─────────────────────────────────────────────────────────
export class CoffeeWorldSim {
  readonly state: GameState;
  readonly log: string[] = [];
  readonly commands: Record<string, number> = {};
  readonly probes: ProbeResult[] = [];
  now = START_WALL_CLOCK;
  elapsedSeconds = 0;

  private readonly rng: () => number;
  private todos: string[] = [];
  private lastAct = 1;
  private lastBossName: string | null = null;

  constructor(readonly seed = 20261201) {
    this.rng = mulberry32(seed);
    this.state = createInitialState();
    this.lastAct = getCurrentAct(this.state);
    this.lastBossName = getPendingBoss(this.state)?.name ?? null;
    // La UI llama Date.now() para timers de estado (p. ej. unlockFriday). Se
    // reemplaza por el reloj simulado para que la partida sea determinista.
    Date.now = () => this.now;
  }

  /** Ejecuta un comando real del parser. */
  cmd(line: string): string[] {
    const action = line.split(/\s+/)[0];
    this.commands[action] = (this.commands[action] ?? 0) + 1;
    this.todos.push(`> ${line}`);
    const result = runCommand(this.state, line, {
      devMode: false,
      now: this.now,
      random: this.rng,
    });
    this.log.push(...this.todos, ...result.messages);
    this.todos = [];
    return result.messages;
  }

  /** Un tick del loop de la UI (1 s): producción, jueves, narrativa, logros. */
  tick(seconds = 1): string[] {
    const messages: string[] = [];
    for (let i = 0; i < seconds; i++) {
      this.now += 1000;
      this.elapsedSeconds += 1;
      produceCoffee(this.state, this.now);
      if (this.state.thursdayModeUnlocked) {
        messages.push(...tickThursday(this.state, this.rng));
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

  /** Entra a la dungeon del boss, navega hasta la casilla B y pelea hasta matarlo. */
  defeatBoss(boss: Boss): BossCheckpoint {
    const before = {
      simSeconds: this.elapsedSeconds,
      totalCoffee: this.state.totalCoffee,
      charisma: this.state.charisma,
      coffeeStrength: this.state.coffeeStrength,
    };
    const dkey = boss.dungeon;
    const dungeons = createDungeons();
    const dungeon = dungeons[dkey];

    this.cmd(`explore ${firstAlias(DUNGEON_ALIASES, dkey)}`);
    // Navegación por el mapa real persistido en el estado.
    const map = this.state.dungeonMaps[dkey] ?? dungeon.map;
    const path = pathTo(map, this.state.playerPos, dungeon.boss);
    for (let i = 1; i < path.length; i++) {
      const dx = path[i].x - path[i - 1].x;
      const dy = path[i].y - path[i - 1].y;
      const dir = DIRECTIONS.find(([, ddx, ddy]) => ddx === dx && ddy === dy);
      if (dir) this.cmd(`go ${dir[0]}`);
    }

    let hits = 0;
    let healthAtFirstHit = this.state.currentBoss?.health ?? -1;
    while (!this.state.defeatedBosses.includes(boss.name) && hits < 2000) {
      const messages = this.cmd('fight');
      if (has(messages, 'Espera')) {
        this.tick(1);
        continue;
      }
      if (hits === 0) healthAtFirstHit = this.state.bosses.find((b) => b.name === boss.name)?.health ?? -1;
      hits += 1;
      this.tick(2); // cooldown de boss = 2 s
    }
    const defeated = this.state.defeatedBosses.includes(boss.name);
    this.cmd('exit');

    return {
      boss: boss.name,
      act: boss.act,
      reached: healthAtFirstHit >= 0,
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
    const startLevel = this.state.fridayLevel;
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
      if (has(messages, 'Nuevo jueves')) break;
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

  /** Corre el Finde completo (2 h) para verificar el cierre y el multiplicador x3. */
  playFriday(): void {
    if (!this.state.fridayUnlocked) return;
    for (let i = 0; i < 7300; i++) {
      const messages = this.tick(1);
      if (has(messages, 'El Buen Finde ha terminado')) return;
    }
  }

  totalEvents(): number {
    return Object.values(this.state.thursdayStats.eventsEncountered).reduce((a, b) => a + b, 0);
  }

  // ── Roguelike ──────────────────────────────────────────────────────
  playRogueRun(events = 5): FullRunReport['rogueRun'] {
    const coffeeBefore = this.state.coffee;
    const bonusBefore = this.state.persistentBonuses.cps;
    const started = has(this.cmd('rogue'), 'Run #');
    let done = 0;
    if (started) {
      for (let i = 0; i < events; i++) {
        this.cmd(i % 2 === 0 ? 'risk' : 'safe');
        done += 1;
      }
    }
    const completed = has(this.cmd('endrun'), 'Run completada');
    return {
      started,
      events: done,
      coffeeBefore: Math.floor(coffeeBefore),
      coffeeAfter: Math.floor(this.state.coffee),
      bonusBefore,
      bonusAfter: this.state.persistentBonuses.cps,
      completed,
    };
  }

  // ── Probes de estado conocido (no fallan el harness) ───────────────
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

// `endFriday` se usa directo en `tick`: mismo efecto que el tick del servicio.

// ── Partida completa ─────────────────────────────────────────────────
export function runFullGame(seed = 20261201): FullRunReport {
  const sim = new CoffeeWorldSim(seed);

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
  for (const boss of sim.state.bosses) {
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

  // Fase 3 — desbloqueo del Feliz Jueves (totalCoffee >= 100.000 + 6 bosses)
  let thursdayUnlockedAt: number | null = null;
  if (sim.state.defeatedBosses.length >= 6) {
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

  // Créditos (requisito declarado: historia completa)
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
        // tras el Finde, el jueves sigue corriendo: activarlo de nuevo
        sim.cmd('jueves');
      } else if (!sim.state.postGameCompleted) {
        // jueves fallido: resetThursday ya lo dejó en 9:00
        sim.cmd('jueves');
      }
    }
  }

  // Fase 5 — roguelike y créditos finales
  const rogueAccepted = has(sim.cmd('rogue'), 'Run #');
  const rogueRun = sim.playRogueRun();
  const finalCredits = sim.cmd('credits');

  // Probes de bugs conocidos (solo evidencia; no afectan veredicto)
  const probes: ProbeResult[] = sim.probes;

  const report: FullRunReport = {
    seed,
    totalSimSeconds: sim.elapsedSeconds,
    commands: sim.commands,
    bosses,
    thursdayUnlockedAt,
    thursdays,
    fridayCycles,
    postGameCompleted: sim.state.postGameCompleted,
    rogueAccepted,
    rogueRun,
    credits: { available: has(creditsMessages, 'Gracias por jugar'), messages: creditsMessages },
    final: {
      coffee: Math.floor(sim.state.coffee),
      totalCoffee: Math.floor(sim.state.totalCoffee),
      cps: Math.floor(sim.state.cps),
      charisma: sim.state.charisma,
      coffeeStrength: sim.state.coffeeStrength,
      bosses: sim.state.defeatedBosses.length,
      act: getCurrentAct(sim.state),
      achievements: sim.state.achievements.length,
      thursdayUnlocked: sim.state.thursdayModeUnlocked,
      fridayLevel: sim.state.fridayLevel,
      postGameCompleted: sim.state.postGameCompleted,
      nonFiniteFields: sim.nonFiniteFields(),
    },
    probes,
  };
  return report;
}
