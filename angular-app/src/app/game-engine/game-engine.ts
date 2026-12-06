// Motor puro de Coffee World (sin DOM). Fuente única de verdad de reglas.
import {
  ACTS,
  ACHIEVEMENTS,
  BLESSING_COST_FO,
  BLESSING_DURATION_S,
  BLESSING_MAX_ACTIVE,
  BOSS_COUNTER_BASE,
  BOSS_COUNTER_PER_ACT,
  BOSS_DAMAGE_FACTOR,
  BOSS_DAMAGE_MIN,
  DIALOGUES,
  DONATE_COOLDOWN_MS,
  DONATE_COST,
  DONATE_CPS_BONUS,
  DONATE_DURATION_MS,
  EMERGENCY_BASE_COFFEE,
  EMERGENCY_COOLDOWN_MS,
  EMERGENCY_COST_FO,
  EMERGENCY_CPS_WINDOW_S,
  EMERGENCY_MAX_THRESHOLD_RATIO,
  FIGHT_COOLDOWN_BOSS_MS,
  FIGHT_COOLDOWN_MONSTER_MS,
  FO_MAX,
  FO_PER_CURSE,
  FO_PER_FRIDAY,
  FO_PER_THURSDAY,
  FRIDAY_DURATION_MS,
  FRIDAY_THRESHOLDS,
  INITIAL_BOSSES,
  INITIAL_FAVOR_OFICINA,
  INITIAL_UPGRADES,
  LEGACY_BOSS_SPAWN_AT,
  MAIL_COOLDOWN_MS,
  MONSTER_COUNTER_BASE,
  MONSTER_COUNTER_PER_ACT,
  MONSTER_DAMAGE_FACTOR,
  MONSTER_DAMAGE_MIN,
  OFFLINE_ACT_MAX_HOURS,
  OFFLINE_AVAILABLE_BOSS_MAX_MS,
  OFFLINE_MAX_MS,
  OFFLINE_MIN_SECONDS,
  OFFLINE_RATE,
  OFFLINE_RULES,
  PLAYER_BASE_HEALTH,
  PLAYER_HEALTH_PER_STAT,
  POST_GAME_COMPLETION_FRIDAY_LEVEL,
  ROGUE_BONUS_CAP,
  ROGUE_DEFEAT_COOLDOWN_MS,
  ROGUE_EVENT_DEFS,
  ROGUE_EVENTS,
  ROGUE_HIGH_SCORE,
  ROGUE_HIGH_SCORE_BONUS,
  ROGUE_MESSAGES,
  ROGUE_RETIRE_COOLDOWN_MS,
  ROGUE_START_RESERVE,
  ROGUE_WIN_BONUS,
  ROGUELIKE_UNLOCK_FRIDAY_LEVEL,
  SAVE_VERSION,
  THURSDAY_END,
  THURSDAY_EVENT_CHECK_INTERVAL,
  THURSDAY_EVENT_PROBABILITY,
  THURSDAY_EVENTS,
  THURSDAY_HOUR_POINTS,
  THURSDAY_POINT_RETENTION_RATIO,
  THURSDAY_START,
  THURSDAY_TICK_SECONDS,
  THURSDAY_UPGRADE_POINTS,
  THURSDAY_UPGRADE_POINTS_CAP,
  WORK_COOLDOWN_MS,
  actBossDisplayName,
  actByNumber,
  bossDisplayName,
  cloneDungeonMap,
  createDungeons,
  getDungeonAlias,
  type Boss,
  type DungeonDef,
  type DungeonMonster,
  type RogueOptionDef,
  type RogueOutcomeDef,
  type ThursdayEventDef,
  type Upgrade
} from './content';

export interface ActiveEvent {
  name: string;
  type: 'curse' | 'blessing';
  duration: number;
  factor?: number;
  cooldownFactor?: number;
  points?: number; // se acredita al expirar, nunca al empezar (§2.4)
}

export interface CurrentMonster extends DungeonMonster {
  x: number;
  y: number;
  maxHealth: number;
}

export interface ThursdayStats {
  thursdaysSurvived: number;
  totalThursdayTime: number;
  eventsEncountered: Record<string, number>;
  fridaysUnlocked: number;
  bestPointsRecord: number;
}

export interface GameState {
  saveVersion: number;
  coffee: number;
  totalCoffee: number;
  cps: number;
  charisma: number;
  coffeeStrength: number;
  upgrades: Record<string, Upgrade>;
  achievements: string[];
  currentBoss: Boss | null;
  defeatedBosses: string[];
  bosses: Boss[];
  currentDialogueIndex: number;
  lastMailTime: number;
  lastWorkTime: number;
  worked: boolean;
  cpsMilestones: number;
  lastFightTime: number;
  donateEndTime: number;
  lastDonateTime: number;
  inDungeon: boolean;
  currentDungeonKey: string | null;
  playerPos: { x: number; y: number };
  dungeonMaps: Record<string, string[][]>;
  currentMonster: CurrentMonster | null;
  // Vida por monstruo de dungeon, con clave `${dungeonKey}:${x}:${y}`.
  dungeonMonsterHealth: Record<string, number>;
  // Vida del jugador (§9.1). El máximo se deriva de las estadísticas.
  playerHealth: number;
  // Última vez que se guardó/produjo, para el catch-up offline (§9.2).
  lastSeen: number | null;
  thursdayModeUnlocked: boolean;
  // O25: marca persistida para no re-otorgar los 20 FO iniciales.
  initialFavorGranted: boolean;
  thursdayTime: number;
  thursdayHoursScored: number;
  thursdayUpgradesScored: number;
  favorOficina: number;
  emergencyCooldownUntil: number;
  buenFindePoints: number;
  fridayLevel: number;
  fridayUnlocked: boolean;
  fridayEndTime: number;
  activeThursdayEvents: ActiveEvent[];
  postGameCompleted: boolean;
  thursdayStats: ThursdayStats;
  roguelikeModeActive: boolean;
  roguelikeRuns: number;
  roguelikeWins: number;
  roguelikeDefeats: number;
  roguelikeRetired: number;
  roguelikeScore: number;
  roguelikeResource: number;
  roguelikeEventIndex: number;
  roguelikeCooldownUntil: number;
  persistentBonuses: { cps: number };
  // Deprecado: queda en 1.0 por compatibilidad de saves y no se usa (§3.3).
  nextRunMultiplier: number;
  godMode: boolean;
}

export interface ActionResult {
  ok: boolean;
  messages: string[];
}

// ── Normalización / validación ────────────────────────────────────────
// O27: ningún número persistido puede quedar en Infinity (JSON lo convierte en
// `null`). Los valores extremos se clavan en este techo seguro.
export const MAX_SAFE_GAME_VALUE = 1e15;

function clampSafeNumber(value: number, defaultValue: number): number {
  if (Number.isNaN(value)) return defaultValue;
  if (value === Number.POSITIVE_INFINITY) return MAX_SAFE_GAME_VALUE;
  if (value === Number.NEGATIVE_INFINITY || value < 0) return defaultValue;
  return Math.min(value, MAX_SAFE_GAME_VALUE);
}

export function normalizeInteger(value: unknown, defaultValue = 0): number {
  const parsed = typeof value === 'number' ? value : parseInt(String(value), 10);
  if (Number.isNaN(parsed)) return defaultValue;
  const clamped = clampSafeNumber(parsed, defaultValue);
  return Math.floor(clamped);
}

export function normalizeFloat(value: unknown, defaultValue = 0): number {
  const parsed = typeof value === 'number' ? value : parseFloat(String(value));
  if (Number.isNaN(parsed)) return defaultValue;
  return clampSafeNumber(parsed, defaultValue);
}

function emptyThursdayStats(): ThursdayStats {
  return { thursdaysSurvived: 0, totalThursdayTime: 0, eventsEncountered: {}, fridaysUnlocked: 0, bestPointsRecord: 0 };
}

export function createInitialState(): GameState {
  const maps: Record<string, string[][]> = {};
  const dungeons = createDungeons();
  for (const key of Object.keys(dungeons)) {
    maps[key] = cloneDungeonMap(dungeons[key].map);
  }
  const state: GameState = {
    saveVersion: SAVE_VERSION,
    coffee: 0,
    totalCoffee: 0,
    cps: 0,
    charisma: 0,
    coffeeStrength: 0,
    upgrades: JSON.parse(JSON.stringify(INITIAL_UPGRADES)),
    achievements: [],
    currentBoss: null,
    defeatedBosses: [],
    bosses: JSON.parse(JSON.stringify(INITIAL_BOSSES)),
    currentDialogueIndex: 0,
    lastMailTime: 0,
    lastWorkTime: 0,
    worked: false,
    cpsMilestones: 0,
    lastFightTime: 0,
    donateEndTime: 0,
    lastDonateTime: 0,
    inDungeon: false,
    currentDungeonKey: null,
    playerPos: { x: 0, y: 0 },
    dungeonMaps: maps,
    currentMonster: null,
    dungeonMonsterHealth: {},
    playerHealth: PLAYER_BASE_HEALTH,
    lastSeen: null,
    thursdayModeUnlocked: false,
    initialFavorGranted: false,
    thursdayTime: 0,
    thursdayHoursScored: 0,
    thursdayUpgradesScored: 0,
    favorOficina: 0,
    emergencyCooldownUntil: 0,
    buenFindePoints: 0,
    fridayLevel: 0,
    fridayUnlocked: false,
    fridayEndTime: 0,
    activeThursdayEvents: [],
    postGameCompleted: false,
    thursdayStats: emptyThursdayStats(),
    roguelikeModeActive: false,
    roguelikeRuns: 0,
    roguelikeWins: 0,
    roguelikeDefeats: 0,
    roguelikeRetired: 0,
    roguelikeScore: 0,
    roguelikeResource: ROGUE_START_RESERVE,
    roguelikeEventIndex: 0,
    roguelikeCooldownUntil: 0,
    persistentBonuses: { cps: 1.0 },
    nextRunMultiplier: 1.0,
    godMode: false
  };
  state.playerHealth = getPlayerMaxHealth(state);
  return state;
}

// Normaliza el estado y devuelve cuántos valores tuvo que corregir.
export function validateGameValues(state: GameState): number {
  let fixes = 0;
  // O26: la migración de spawnAt solo aplica a saves anteriores a v8. Un save
  // v8 nuevo en la banda 2.400–2.999 debe conservar el gate de 3.000.
  const incomingSaveVersion = normalizeInteger(state.saveVersion, 0);
  const scalarKeys = [
    'saveVersion', 'coffee', 'totalCoffee', 'cps', 'charisma', 'coffeeStrength',
    'lastMailTime', 'lastWorkTime', 'lastFightTime', 'donateEndTime', 'lastDonateTime',
    'currentDialogueIndex', 'thursdayTime', 'buenFindePoints', 'fridayLevel',
    'fridayEndTime', 'roguelikeRuns', 'nextRunMultiplier', 'roguelikeWins',
    'roguelikeDefeats', 'roguelikeRetired', 'roguelikeScore', 'roguelikeResource',
    'roguelikeEventIndex', 'roguelikeCooldownUntil', 'playerHealth', 'lastSeen', 'cpsMilestones'
  ] as const;
  const previousScalars = scalarKeys.map(key => state[key]);

  state.saveVersion = SAVE_VERSION;
  state.coffee = normalizeFloat(state.coffee);
  state.totalCoffee = normalizeFloat(state.totalCoffee);
  state.cps = normalizeFloat(state.cps);
  state.charisma = normalizeInteger(state.charisma);
  state.coffeeStrength = normalizeInteger(state.coffeeStrength);
  state.lastMailTime = normalizeInteger(state.lastMailTime);
  state.lastWorkTime = normalizeInteger(state.lastWorkTime);
  state.lastFightTime = normalizeInteger(state.lastFightTime);
  state.donateEndTime = normalizeInteger(state.donateEndTime);
  state.lastDonateTime = normalizeInteger(state.lastDonateTime);
  state.currentDialogueIndex = normalizeInteger(state.currentDialogueIndex);
  state.thursdayTime = normalizeInteger(state.thursdayTime);
  // Migración v2/v3: los campos nuevos del jueves arrancan en 0 y el FO se clampea al tope.
  state.thursdayHoursScored = Math.min(
    normalizeInteger(state.thursdayHoursScored),
    Math.floor((THURSDAY_END - THURSDAY_START) / 3600)
  );
  state.thursdayUpgradesScored = Math.min(normalizeInteger(state.thursdayUpgradesScored), THURSDAY_UPGRADE_POINTS_CAP);
  state.favorOficina = Math.min(normalizeInteger(state.favorOficina), FO_MAX);
  // O25: un save viejo ya dentro del Jueves (con reloj avanzado, FO en 0 y sin
  // marca) recibe los 20 FO iniciales una sola vez. La marca persiste.
  if (typeof state.initialFavorGranted !== 'boolean') {
    state.initialFavorGranted = false;
  }
  if (!state.initialFavorGranted && state.thursdayModeUnlocked && state.thursdayTime > 0) {
    // O25: la marca persistida es la fuente de verdad, no saveVersion (v7
    // existió mucho antes que el FO inicial). Un legacy sin marca recibe los
    // 20 una sola vez; la marca evita re-otorgarlos.
    if (state.favorOficina === 0) {
      state.favorOficina = Math.min(FO_MAX, INITIAL_FAVOR_OFICINA);
    }
    state.initialFavorGranted = true;
    fixes += 1;
  }
  state.emergencyCooldownUntil = normalizeInteger(state.emergencyCooldownUntil);
  state.buenFindePoints = normalizeInteger(state.buenFindePoints);
  state.fridayLevel = normalizeInteger(state.fridayLevel);
  state.fridayEndTime = normalizeInteger(state.fridayEndTime);
  state.roguelikeRuns = normalizeInteger(state.roguelikeRuns);
  // Migración v2/v3/v4 → v5: la run arranca con Reserva 80, índice 0 y contadores en 0.
  state.roguelikeWins = normalizeInteger(state.roguelikeWins);
  state.roguelikeDefeats = normalizeInteger(state.roguelikeDefeats);
  state.roguelikeRetired = normalizeInteger(state.roguelikeRetired);
  state.roguelikeScore = normalizeInteger(state.roguelikeScore);
  state.roguelikeResource = normalizeInteger(state.roguelikeResource, ROGUE_START_RESERVE);
  state.roguelikeEventIndex = Math.min(normalizeInteger(state.roguelikeEventIndex), ROGUE_EVENTS);
  state.roguelikeCooldownUntil = normalizeInteger(state.roguelikeCooldownUntil);
  state.nextRunMultiplier = 1.0; // deprecado (§3.3)
  state.cpsMilestones = normalizeInteger(state.cpsMilestones);
  // Migración v2..v5 → v6 (§9.1): sin `playerHealth` el jugador arranca con la vida máxima.
  const maxHealth = getPlayerMaxHealth(state);
  state.playerHealth = Math.min(Math.max(normalizeInteger(state.playerHealth, maxHealth), 1), maxHealth);
  // Migración v2..v5 → v6 (§9.2) + O27: un save sin `lastSeen` (o con 0/negativo)
  // no da catch-up; 0 regalaría 8 h falsas. Solo un timestamp positivo es válido.
  const lastSeen = state.lastSeen;
  if (typeof lastSeen === 'number' && Number.isFinite(lastSeen) && lastSeen > 0) {
    state.lastSeen = Math.floor(lastSeen);
  } else {
    state.lastSeen = null;
  }

  // Migración v6 → v7: flag `worked` para el paso Trabajar (correo no lo completa).
  if (typeof state.worked !== 'boolean') {
    state.worked = state.totalCoffee > 0 || (state.upgrades?.upgrade1?.owned ?? 0) > 0;
    fixes += 1;
  }

  for (let i = 0; i < scalarKeys.length; i++) {
    if (state[scalarKeys[i]] !== previousScalars[i]) fixes += 1;
  }

  if (!Array.isArray(state.achievements)) {
    state.achievements = [];
    fixes += 1;
  }
  if (!Array.isArray(state.defeatedBosses)) {
    state.defeatedBosses = [];
    fixes += 1;
  }
  // O27: solo se aceptan jefes conocidos y en el orden de la campaña. Un nombre
  // desconocido o un salto de acto no debe inflar `getCurrentAct` ni los logros.
  const knownBosses = INITIAL_BOSSES.map(boss => boss.name);
  const sanitizedBosses: string[] = [];
  for (const name of knownBosses) {
    if (state.defeatedBosses.includes(name)) {
      sanitizedBosses.push(name);
    } else {
      break;
    }
  }
  if (sanitizedBosses.length !== state.defeatedBosses.length ||
      sanitizedBosses.some((name, index) => name !== state.defeatedBosses[index])) {
    state.defeatedBosses = sanitizedBosses;
    fixes += 1;
  }
  if (!Array.isArray(state.bosses) || state.bosses.length === 0) {
    state.bosses = JSON.parse(JSON.stringify(INITIAL_BOSSES));
    fixes += 1;
  }
  // O26: si el próximo jefe pendiente ya estaba disponible con el umbral viejo,
  // se re-deriva `spawnAt` para que el save no quede trabado sin jefe.
  const nextPending = state.bosses.find(boss => !state.defeatedBosses.includes(boss.name));
  const legacySpawnAt = nextPending ? LEGACY_BOSS_SPAWN_AT[nextPending.name] : undefined;
  if (incomingSaveVersion < 8 && nextPending && legacySpawnAt !== undefined && state.totalCoffee >= legacySpawnAt && state.totalCoffee < nextPending.spawnAt) {
    nextPending.spawnAt = legacySpawnAt;
    fixes += 1;
  }
  if (!Array.isArray(state.activeThursdayEvents)) {
    state.activeThursdayEvents = [];
    fixes += 1;
  }
  // Normaliza eventos de saves v2/v3: nombre conocido, `duration` acotada a la del evento
  // (tope 240 ticks), `type` válido y puntos de §2.4 cuando el save no los traía.
  const knownThursdayEvents = new Map(THURSDAY_EVENTS.map(template => [template.name, template]));
  state.activeThursdayEvents = state.activeThursdayEvents
    .filter(event => Boolean(event) && typeof event === 'object' && (knownThursdayEvents.has(event.name) || event.name === 'Bendición'))
    .map(event => {
      const template = knownThursdayEvents.get(event.name);
      const maxDuration = template ? template.duration : BLESSING_DURATION_S;
      event.type = template ? template.type : 'blessing';
      event.duration = Math.min(Math.max(normalizeInteger(event.duration, maxDuration), 1), maxDuration);
      event.points = normalizeInteger(event.points, template?.points ?? 0);
      if (event.factor !== undefined) event.factor = normalizeFloat(event.factor, template?.factor ?? 1);
      if (event.cooldownFactor !== undefined) {
        event.cooldownFactor = normalizeFloat(event.cooldownFactor, template?.cooldownFactor ?? 1);
      }
      return event;
    });
  if (!state.persistentBonuses || typeof state.persistentBonuses !== 'object') {
    state.persistentBonuses = { cps: 1.0 };
    fixes += 1;
  }
  const previousCpsBonus = state.persistentBonuses.cps;
  state.persistentBonuses.cps = normalizeFloat(state.persistentBonuses.cps, 1.0) || 1.0;
  applyPermanentBonuses(state); // topa el bonus acumulado en +40% (§3.3)
  if (state.persistentBonuses.cps !== previousCpsBonus) fixes += 1;
  if (!state.thursdayStats || typeof state.thursdayStats !== 'object' || Array.isArray(state.thursdayStats)) {
    state.thursdayStats = emptyThursdayStats();
    fixes += 1;
  }
  // O27: un save viejo puede traer `thursdayStats` incompleto; sin
  // `eventsEncountered` el próximo evento rompería. Se normaliza sin crashear.
  const stats = state.thursdayStats;
  stats.thursdaysSurvived = normalizeInteger(stats.thursdaysSurvived);
  stats.totalThursdayTime = normalizeInteger(stats.totalThursdayTime);
  stats.fridaysUnlocked = normalizeInteger(stats.fridaysUnlocked);
  stats.bestPointsRecord = normalizeInteger(stats.bestPointsRecord);
  if (!stats.eventsEncountered || typeof stats.eventsEncountered !== 'object' || Array.isArray(stats.eventsEncountered)) {
    stats.eventsEncountered = {};
    fixes += 1;
  } else {
    for (const key of Object.keys(stats.eventsEncountered)) {
      stats.eventsEncountered[key] = normalizeInteger(stats.eventsEncountered[key]);
    }
  }
  if (!state.playerPos || typeof state.playerPos !== 'object' || Array.isArray(state.playerPos)) {
    state.playerPos = { x: 0, y: 0 };
    fixes += 1;
  } else {
    const previousX = state.playerPos.x;
    const previousY = state.playerPos.y;
    state.playerPos.x = normalizeInteger(state.playerPos.x);
    state.playerPos.y = normalizeInteger(state.playerPos.y);
    if (state.playerPos.x !== previousX || state.playerPos.y !== previousY) fixes += 1;
  }
  if (!state.dungeonMaps || typeof state.dungeonMaps !== 'object' || Array.isArray(state.dungeonMaps)) {
    state.dungeonMaps = {};
    fixes += 1;
  }
  const defaults = createDungeons();
  for (const key of Object.keys(defaults)) {
    if (!Array.isArray(state.dungeonMaps[key])) {
      state.dungeonMaps[key] = cloneDungeonMap(defaults[key].map);
      fixes += 1;
    }
  }
  if (!state.dungeonMonsterHealth || typeof state.dungeonMonsterHealth !== 'object' || Array.isArray(state.dungeonMonsterHealth)) {
    state.dungeonMonsterHealth = {};
    fixes += 1;
  } else {
    for (const key of Object.keys(state.dungeonMonsterHealth)) {
      const health = state.dungeonMonsterHealth[key];
      const normalized = normalizeInteger(health);
      if (normalized !== health) {
        state.dungeonMonsterHealth[key] = normalized;
        fixes += 1;
      }
    }
  }
  state.currentMonster = state.currentMonster ?? null;
  if (!state.inDungeon) {
    state.currentDungeonKey = null;
  }

  // Migración de logros: las entradas legacy de boss eran texto, no claves.
  const legacyPrefix = 'Derrotaste a ';
  const cleanedAchievements = state.achievements.filter(
    achievement => typeof achievement === 'string' && !achievement.startsWith(legacyPrefix)
  );
  if (cleanedAchievements.length !== state.achievements.length) {
    state.achievements = cleanedAchievements;
    fixes += 1;
  }
  for (const achievement of ACHIEVEMENTS) {
    if (achievement.stat !== 'defeatedBosses') continue;
    if (state.defeatedBosses.length >= achievement.threshold && !state.achievements.includes(achievement.key)) {
      state.achievements.push(achievement.key);
      fixes += 1;
    }
  }

  for (const key in state.upgrades) {
    const upgrade = state.upgrades[key];
    if (!upgrade || typeof upgrade !== 'object') {
      state.upgrades[key] = { ...INITIAL_UPGRADES[key] };
      fixes += 1;
      continue;
    }
    const previousOwned = upgrade.owned;
    const previousCost = upgrade.cost;
    upgrade.owned = normalizeInteger(upgrade.owned);
    if (!Number.isFinite(upgrade.cost) || upgrade.cost <= 0) {
      upgrade.cost = INITIAL_UPGRADES[key]?.cost ?? 0;
    } else {
      upgrade.cost = Math.min(upgrade.cost, MAX_SAFE_GAME_VALUE);
    }
    if (upgrade.owned !== previousOwned || upgrade.cost !== previousCost) fixes += 1;
  }

  return fixes;
}

// ── Actos ─────────────────────────────────────────────────────────────
export function getCurrentAct(state: GameState): number {
  return Math.min(ACTS.length, state.defeatedBosses.length + 1);
}

export function getActRange(act: number): { start: number; end: number } {
  const def = actByNumber(act);
  return { start: def.start, end: def.end };
}

// Campaña terminada = todos los jefes derrotados (post-game). En ese estado el
// acto 6 ya no tiene un jefe pendiente que justifique cerrar las compras.
export function isCampaignComplete(state: GameState): boolean {
  return state.defeatedBosses.length >= state.bosses.length;
}

export function getActProgress(state: GameState): number {
  const act = getCurrentAct(state);
  const boss = state.bosses.find(candidate => candidate.act === act);
  const target = boss?.spawnAt ?? getActRange(act).end;
  if (target <= 0) return 1;
  return Math.min(Math.max(state.totalCoffee / target, 0), 1);
}

export function isBossDefeated(state: GameState, name: string): boolean {
  return state.defeatedBosses.includes(name);
}

export function isBossAvailable(state: GameState, boss: Boss): boolean {
  return boss.act === getCurrentAct(state) && state.totalCoffee >= boss.spawnAt && !isBossDefeated(state, boss.name);
}

export function isDungeonUnlocked(state: GameState, dungeonKey: string): boolean {
  const boss = state.bosses.find(b => b.dungeon === dungeonKey);
  if (!boss) return false;
  return boss.act <= getCurrentAct(state);
}

export function getPendingBoss(state: GameState): Boss | undefined {
  return state.bosses.find(b => isBossAvailable(state, b));
}

// Próximo jefe que todavía no cayó, disponible o no. Lo usan O2 (el crédito
// offline no puede saltear el gate) y O26 (re-derivar el umbral legacy).
export function getNextUndefeatedBoss(state: GameState): Boss | undefined {
  return state.bosses.find(boss => !state.defeatedBosses.includes(boss.name));
}

// ── Costos y compras ──────────────────────────────────────────────────
export function getUpgradeCost(upgrade: Upgrade): number {
  return upgrade.cost * Math.pow(1.15, upgrade.owned);
}

// Una mejora queda bloqueada cuando el acto cerró y no es una mejora de combate
// con jefe pendiente. En post-game (campaña completa) ya no hay acto que cerrar:
// todas las mejoras vuelven a comprarse. Único lugar de la regla: lo usan buy y
// las recomendaciones.
export function isUpgradeLockedByAct(state: GameState, upgrade: Upgrade): boolean {
  if (isCampaignComplete(state)) return false;
  const act = getCurrentAct(state);
  const { end } = getActRange(act);
  const pending = getPendingBoss(state);
  const combatUpgrade = Boolean(upgrade.coffeeStrengthIncrease || upgrade.charismaIncrease);
  return state.totalCoffee >= end && !(pending && combatUpgrade);
}

export function buyUpgrade(state: GameState, upgradeKey: string): ActionResult {
  const upgrade = state.upgrades[upgradeKey];
  if (!upgrade) return { ok: false, messages: [`❓ No existe la mejora "${upgradeKey}". Escribí "lista mejoras" para ver el catálogo.`] };

  const cost = getUpgradeCost(upgrade);
  if (state.coffee < cost) {
    const faltan = Math.max(0, Math.ceil(cost - state.coffee));
    return { ok: false, messages: [`❌ No te alcanza: ${upgrade.name} cuesta ${Math.round(cost)} café y tenés ${Math.floor(state.coffee)}. Te faltan ${faltan}.`] };
  }

  if (isUpgradeLockedByAct(state, upgrade)) {
    const act = getCurrentAct(state);
    const pending = getPendingBoss(state);
    const bossName = pending ? bossDisplayName(pending) : actBossDisplayName(act);
    return { ok: false, messages: [`🔒 El Acto ${act} está cerrado: derrotá a ${bossName} para desbloquear esta mejora.`] };
  }

  state.coffee -= cost;
  upgrade.owned += 1;
  state.cps += upgrade.cpsIncrease || 0;
  state.charisma += upgrade.charismaIncrease || 0;
  state.coffeeStrength += upgrade.coffeeStrengthIncrease || 0;

  // §2.2: +30 por mejora comprada durante el jueves, con tope de 10 por jueves.
  if (isThursdayActive(state) && state.thursdayUpgradesScored < THURSDAY_UPGRADE_POINTS_CAP) {
    state.thursdayUpgradesScored += 1;
    addThursdayPoints(state, THURSDAY_UPGRADE_POINTS);
  }
  const combatUpgrade = Boolean(upgrade.coffeeStrengthIncrease || upgrade.charismaIncrease);
  const messages = [`🛒 Compraste ${upgrade.name} por ${Math.round(cost)} café. Te quedan ${Math.floor(state.coffee)}. CPS: ${state.cps}.`];
  if (combatUpgrade) messages.push(`❤️ Vida máxima: ${getPlayerMaxHealth(state)}. Te curás al entrar o salir.`);
  return { ok: true, messages };
}

// ── Producción ────────────────────────────────────────────────────────
export function getCpsMultiplier(state: GameState): number {
  let multiplier = 1;
  if (state.thursdayModeUnlocked) {
    for (const event of state.activeThursdayEvents) {
      if (typeof event.factor === 'number') multiplier *= event.factor;
    }
  }
  if (state.fridayUnlocked) multiplier *= 3;
  if (state.persistentBonuses && state.persistentBonuses.cps !== 1.0) {
    multiplier *= state.persistentBonuses.cps;
  }
  return multiplier;
}

export function calculateEffectiveCPS(state: GameState, now = Date.now()): number {
  let effective = state.cps;
  if (now < state.donateEndTime) effective *= 1 + DONATE_CPS_BONUS;
  effective *= getCpsMultiplier(state);
  return effective;
}

const CPS_MILESTONES: readonly { total: number; bonus: number }[] = [
  { total: 100, bonus: 1 },
  { total: 400, bonus: 1 },
  { total: 750, bonus: 2 },
  { total: 1000, bonus: 2 }
];

// Hitos de CPS derivados de totalCoffee; se aplican una sola vez y un save
// cargado por encima de un umbral los recibe al entrar.
export function checkCpsMilestones(state: GameState): string[] {
  let count = Math.min(normalizeInteger(state.cpsMilestones), CPS_MILESTONES.length);
  const messages: string[] = [];
  while (count < CPS_MILESTONES.length && state.totalCoffee >= CPS_MILESTONES[count].total) {
    const bonus = CPS_MILESTONES[count].bonus;
    state.cps += bonus;
    count += 1;
    messages.push(`🎁 Hito ${formatExact(CPS_MILESTONES[count - 1].total)}: +${bonus} CPS.`);
  }
  state.cpsMilestones = count;
  return messages;
}

export function produceCoffee(state: GameState, now = Date.now()): number {
  const effective = calculateEffectiveCPS(state, now);
  state.coffee += effective;
  state.totalCoffee += effective;
  return effective;
}

// ── Progreso offline (design §9.2 + integridad O2) ────────────────────
// Acredita la producción del tiempo ausente a 50% del CPS (base + bonus
// permanente), tope 8 h y nunca más que lo que falta para el próximo jefe
// pendiente. Sin donación, Finde, eventos del jueves ni bendición.
interface OfflineCredit {
  seconds: number;
  realSeconds: number;
  offlineCps: number;
  coffee: number;
  cappedByBoss: boolean;
  bindingCap: 'boss' | 'available-boss' | 'act-hours' | 'post-game' | 'none';
  maxHours: number;
  defeatedBosses: number;
  missingForBoss: number;
  nextBoss?: Boss;
}

// O2 final: horas máximas por tramo de campaña (0–1, 2–3, 4–5, 6/post-game).
function offlineMaxHours(state: GameState): number {
  const index = Math.min(state.defeatedBosses.length, OFFLINE_ACT_MAX_HOURS.length - 1);
  return OFFLINE_ACT_MAX_HOURS[index];
}

function computeOfflineCredit(state: GameState, elapsedMs: number, precise = false): OfflineCredit {
  const realSeconds = elapsedMs / 1000;
  const actMaxHours = offlineMaxHours(state);
  let maxMs = Math.min(OFFLINE_MAX_MS, actMaxHours * 3600 * 1000);
  const nextBoss = getNextUndefeatedBoss(state);
  const bossAvailable = nextBoss ? state.totalCoffee >= nextBoss.spawnAt : false;
  if (nextBoss && bossAvailable) {
    maxMs = Math.min(maxMs, OFFLINE_AVAILABLE_BOSS_MAX_MS);
  }
  const creditedMs = Math.min(elapsedMs, maxMs);
  const seconds = precise ? creditedMs / 1000 : Math.floor(creditedMs / 1000);
  const offlineCps = state.cps * (state.persistentBonuses?.cps ?? 1) * OFFLINE_RATE;
  let coffee = precise ? offlineCps * seconds : Math.floor(offlineCps * seconds);

  let cappedByBoss = false;
  let missingForBoss = 0;
  if (nextBoss && !bossAvailable) {
    // Tope por jefe SIEMPRE que falte café para que aparezca.
    missingForBoss = Math.max(0, nextBoss.spawnAt - state.totalCoffee);
    if (coffee > missingForBoss) {
      coffee = Math.floor(missingForBoss);
      cappedByBoss = true;
    }
  }

  let bindingCap: OfflineCredit['bindingCap'] = 'none';
  if (cappedByBoss) bindingCap = 'boss';
  else if (elapsedMs > maxMs) {
    if (nextBoss && bossAvailable) bindingCap = 'available-boss';
    else if (!nextBoss) bindingCap = 'post-game';
    else bindingCap = 'act-hours';
  }

  return {
    seconds,
    realSeconds,
    offlineCps,
    coffee,
    cappedByBoss,
    bindingCap,
    maxHours: actMaxHours,
    defeatedBosses: state.defeatedBosses.length,
    missingForBoss,
    nextBoss
  };
}

function formatThousands(value: number): string {
  return Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatRealAbsence(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) {
    return `${days} día${days === 1 ? '' : 's'}${hours > 0 ? ` ${hours} h` : ''}`;
  }
  if (hours > 0) return `${hours} h ${minutes.toString().padStart(2, '0')} m`;
  if (minutes > 0) return `${minutes} m`;
  return `${seconds} s`;
}

function offlineCapLabel(credit: OfflineCredit): string {
  switch (credit.bindingCap) {
    case 'boss':
      return `el café que faltaba para ${bossDisplayName(credit.nextBoss!)}`;
    case 'available-boss':
      return `${OFFLINE_RULES.availableBossMinutes} min porque el próximo jefe ya está disponible`;
    case 'post-game':
      return `${credit.maxHours} h por ser post-game`;
    case 'act-hours': {
      const range = credit.defeatedBosses <= 1 ? '0–1' : credit.defeatedBosses <= 3 ? '2–3' : credit.defeatedBosses <= 5 ? '4–5' : '6';
      return `${credit.maxHours} h por el tope del acto (${range} jefes derrotados)`;
    }
    default:
      return '';
  }
}

function offlineMessage(credit: OfflineCredit, intro: string): string {
  if (credit.bindingCap === 'none') {
    return `${intro} +${formatThousands(credit.coffee)} café. Sin tope de tiempo: se acreditó toda la ausencia.`;
  }
  return `${intro} +${formatThousands(credit.coffee)} café. Tope aplicado: ${offlineCapLabel(credit)}.`;
}

function formatOfflineCps(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100).replace('.', ',');
}

export function applyOfflineProgress(state: GameState, now: number): string[] {
  const lastSeen = state.lastSeen;
  // O27: `lastSeen` 0/negativo es inválido; tratarlo como ausente evita regalar
  // el tope de 8 h. Un save nuevo (null) tampoco acredita.
  if (lastSeen === null) return [];
  if (!Number.isFinite(lastSeen) || lastSeen <= 0) {
    state.lastSeen = null;
    return [];
  }
  const rawElapsed = now - lastSeen;
  if (!Number.isFinite(rawElapsed) || rawElapsed <= 0) {
    state.lastSeen = now;
    return [];
  }
  state.lastSeen = now;
  if (Math.floor(rawElapsed / 1000) < OFFLINE_MIN_SECONDS) return [];

  // O13: el Finde no se beneficia de la ausencia. Si el jugador se fue con el
  // Finde activo, no se acredita café offline y el temporizador del Finde no se
  // extiende (sigue siendo `fridayEndTime` absoluto, igual que el panel/HUD).
  if (isFridayActive(state, lastSeen)) {
    return ['🍹 La ausencia empezó durante el Buen Finde: no se acredita café offline en esta vuelta (el temporizador no se extiende).'];
  }

  const credit = computeOfflineCredit(state, rawElapsed);
  state.coffee += credit.coffee;
  state.totalCoffee += credit.coffee;
  const messages = [
    offlineMessage(credit, `💾 Volviste después de ${formatRealAbsence(credit.realSeconds)}. Producción offline:`),
    `CPS offline: ${formatOfflineCps(credit.offlineCps)}/s (${Math.round(OFFLINE_RATE * 100)}% del CPS base + bonus permanente; sin buffs temporales).`
  ];
  if (state.thursdayModeUnlocked) {
    messages.push('El reloj del Jueves quedó en pausa: no hay puntos de Finde offline.');
  }
  return messages;
}

// Acredita un bloque de milisegundos ausentes ya calculados por el servicio.
// Las fracciones sub-segundo se acreditan en silencio (evita un aviso por cada
// jitter del setInterval) y el tiempo nunca se descarta (O1/QA).
export function applySuspendedCredit(state: GameState, absentMs: number, now: number): string[] {
  if (!Number.isFinite(absentMs) || absentMs <= 0 || !Number.isFinite(now)) return [];
  // O13: una ausencia que arrancó con el Finde activo no acredita café offline.
  // `lastSeen` igual se actualiza para no reacreditar más tarde y el reloj del
  // Finde no se toca. Las derivas sub-segundo del tick se ignoran en silencio:
  // si no, el aviso se repetiría en cada intervalo y llenaría el log/aria-live.
  if (isFridayActive(state, now - absentMs)) {
    state.lastSeen = now;
    if (absentMs < 1000) return [];
    return ['🍹 La ausencia empezó durante el Buen Finde: no se acredita café offline en esta vuelta (el temporizador no se extiende).'];
  }
  const credit = computeOfflineCredit(state, absentMs, true);
  state.coffee += credit.coffee;
  state.totalCoffee += credit.coffee;
  state.lastSeen = now;
  if (credit.seconds < 1) return [];
  const messages = [
    offlineMessage(credit, `💾 Recuperaste ${formatRealAbsence(credit.realSeconds)} de tiempo suspendido:`),
    `CPS offline: ${formatOfflineCps(credit.offlineCps)}/s (${Math.round(OFFLINE_RATE * 100)}% del CPS base + bonus permanente; sin buffs temporales).`
  ];
  if (state.thursdayModeUnlocked) {
    messages.push('El reloj del Jueves quedó en pausa: no hay puntos de Finde offline.');
  }
  return messages;
}

// ── Narrativa / logros ────────────────────────────────────────────────
export function getLatestDialogueIndex(state: GameState): number {
  const act = getCurrentAct(state);
  let index = 0;
  let bestThreshold = -1;
  for (let i = 0; i < DIALOGUES.length; i++) {
    const dialogue = DIALOGUES[i];
    // Design §5.1: el epílogo del acto 6 espera a los 6 jefes derrotados.
    if (dialogue.requiresBosses !== undefined && state.defeatedBosses.length < dialogue.requiresBosses) continue;
    if (dialogue.act <= act && state.totalCoffee >= dialogue.threshold && dialogue.threshold >= bestThreshold) {
      index = i;
      bestThreshold = dialogue.threshold;
    }
  }
  return index;
}

export function checkAchievements(state: GameState): string[] {
  const unlocked: string[] = [];
  const valueOf = (stat: string): number => {
    switch (stat) {
      case 'totalCoffee': return state.totalCoffee;
      case 'cps': return state.cps;
      case 'charisma': return state.charisma;
      case 'coffeeStrength': return state.coffeeStrength;
      case 'defeatedBosses': return state.defeatedBosses.length;
      default: return 0;
    }
  };
  for (const achievement of ACHIEVEMENTS) {
    if (valueOf(achievement.stat) >= achievement.threshold && !state.achievements.includes(achievement.key)) {
      state.achievements.push(achievement.key);
      unlocked.push(`${achievement.icon} ¡LOGRO DESBLOQUEADO: ${achievement.key}!`);
    }
  }
  const totalOwned = Object.values(state.upgrades).reduce((sum, u) => sum + u.owned, 0);
  const unlockedDungeons = Object.keys(state.dungeonMaps).filter(key => isDungeonUnlocked(state, key)).length;
  const specials: Array<[boolean, string]> = [
    [totalOwned >= 10, 'Coleccionista'],
    [totalOwned >= 50, 'Acumulador Supremo'],
    [unlockedDungeons >= 2, 'Explorador de Mazmorras'],
    [state.totalCoffee >= 1000 && state.charisma >= 10 && state.coffeeStrength >= 10, 'Triple Amenaza'],
    [state.cps >= 100 && state.totalCoffee < 50000, 'Eficiencia Extrema']
  ];
  for (const [condition, key] of specials) {
    if (condition && !state.achievements.includes(key)) {
      state.achievements.push(key);
      unlocked.push(`⭐ ¡LOGRO ESPECIAL: ${key}!`);
    }
  }
  return unlocked;
}

// ── Acciones económicas ───────────────────────────────────────────────
// §9.4: el correo escala con la producción base: 50 + floor(cpsBase × 30).
export function sendMail(state: GameState, now = Date.now()): ActionResult {
  const cooldown = getMailCooldown(state);
  const remaining = cooldown - (now - state.lastMailTime);
  if (remaining > 0) {
    // §4.5 `cooldown`: mm:ss, no segundos crudos.
    return { ok: false, messages: [`⏳ Correo disponible en ${formatCooldownClock(remaining)}.`] };
  }
  const reward = 50 + Math.floor(state.cps * 30);
  state.coffee += reward;
  state.totalCoffee += reward;
  state.lastMailTime = now;
  return { ok: true, messages: [`📧 Correo enviado: +${reward} café.`] };
}

export function getMailCooldown(state: GameState): number {
  let factor = 1;
  for (const event of state.activeThursdayEvents) {
    if (typeof event.cooldownFactor === 'number') factor *= event.cooldownFactor;
  }
  return MAIL_COOLDOWN_MS * factor;
}

export function work(state: GameState, now = Date.now()): ActionResult {
  if (now - state.lastWorkTime < WORK_COOLDOWN_MS) {
    return { ok: false, messages: [`⏳ Esperá ${Math.ceil((WORK_COOLDOWN_MS - (now - state.lastWorkTime)) / 1000)}s para volver a trabajar.`] };
  }
  const earned = 20 + Math.floor(state.charisma / 2);
  state.coffee += earned;
  state.totalCoffee += earned;
  state.lastWorkTime = now;
  state.worked = true;
  return { ok: true, messages: [`Trabajaste duro. Ganaste ${earned} café.`] };
}

// §9.4: cuesta 100 café y da +25% CPS por 90 s; se muestra el retorno con el CPS base
// (sin buffs) y se avisa cuando el neto es negativo.
export function donate(state: GameState, now = Date.now()): ActionResult {
  if (now - state.lastDonateTime < DONATE_COOLDOWN_MS) {
    return { ok: false, messages: [`⏳ Donación disponible en ${formatCooldownClock(DONATE_COOLDOWN_MS - (now - state.lastDonateTime))}.`] };
  }
  if (state.coffee < DONATE_COST) {
    const faltan = Math.max(0, Math.ceil(DONATE_COST - state.coffee));
    return { ok: false, messages: [`❌ No te alcanza: donar cuesta ${DONATE_COST} café y tenés ${Math.floor(state.coffee)}. Te faltan ${faltan}.`] };
  }
  state.coffee -= DONATE_COST;
  state.donateEndTime = now + DONATE_DURATION_MS;
  state.lastDonateTime = now;
  const retorno = Math.floor(state.cps * DONATE_CPS_BONUS * (DONATE_DURATION_MS / 1000));
  const neto = retorno - DONATE_COST;
  const messages = [
    '☕ Donación aceptada: -100 café, +25% CPS por 90 s.',
    `Retorno estimado: +${retorno} café (neto ${neto}).`
  ];
  if (neto < 0) messages.push('⚠️ Con tu CPS actual, esta donación pierde café.');
  return { ok: true, messages };
}

// ── Dungeons y combate ────────────────────────────────────────────────
export function getDungeonMap(state: GameState, key: string): string[][] {
  return state.dungeonMaps[key] ?? [];
}

// §9.1: la vida máxima se deriva de las estadísticas; no se persiste como campo propio.
export function getPlayerMaxHealth(state: GameState): number {
  return PLAYER_BASE_HEALTH + PLAYER_HEALTH_PER_STAT * (state.charisma + state.coffeeStrength);
}

// Daño por `fight`: el jefe pega más fuerte que un monstruo (§9.1).
export function getPlayerDamage(state: GameState, boss: boolean): number {
  const factor = boss ? BOSS_DAMAGE_FACTOR : MONSTER_DAMAGE_FACTOR;
  const minimum = boss ? BOSS_DAMAGE_MIN : MONSTER_DAMAGE_MIN;
  return Math.max(minimum, Math.floor((state.charisma + state.coffeeStrength) * factor));
}

// `actoDeLaMazmorra` es el `act` del boss de esa dungeon, no el acto global (§9.1).
function getDungeonAct(state: GameState, dungeonKey: string | null): number {
  const boss = state.bosses.find(b => b.dungeon === dungeonKey);
  return boss ? boss.act : 1;
}

function getMonsterCounterDamage(state: GameState, dungeonKey: string | null): number {
  return MONSTER_COUNTER_BASE + MONSTER_COUNTER_PER_ACT * getDungeonAct(state, dungeonKey);
}

function getBossCounterDamage(boss: Boss): number {
  return BOSS_COUNTER_BASE + BOSS_COUNTER_PER_ACT * boss.act;
}

function resetDungeonHealth(state: GameState): void {
  for (const boss of state.bosses) boss.health = boss.maxHealth;
  state.dungeonMonsterHealth = {};
}

// §9.1: la derrota expulsa de la mazmorra, restaura la vida y el combate.
function resolvePlayerDefeat(state: GameState, enemyName: string): string[] {
  const dungeon = state.currentDungeonKey ? createDungeons()[state.currentDungeonKey] : undefined;
  const displayName = dungeon ? dungeon.displayName : '';
  state.inDungeon = false;
  state.currentDungeonKey = null;
  state.currentMonster = null;
  state.currentBoss = null;
  resetDungeonHealth(state);
  state.playerHealth = getPlayerMaxHealth(state);
  return [
    `💀 Te quedaste sin fuerzas. ${enemyName} te saca de ${displayName}.`,
    'No perdés café ni progreso. Vida al máximo; la mazmorra reinicia su combate.'
  ];
}

export function enterDungeon(state: GameState, key: string): ActionResult {
  const dungeons = createDungeons();
  const dungeon = dungeons[key];
  if (!dungeon) return { ok: false, messages: ['Mazmorra desconocida.'] };
  if (!isDungeonUnlocked(state, key)) {
    // §4.5 `dungeon_locked`.
    const boss = state.bosses.find(b => b.dungeon === key);
    return { ok: false, messages: [`🔒 ${dungeon.displayName} se abre en el Acto ${boss ? boss.act : 1}.`] };
  }

  state.inDungeon = true;
  state.currentDungeonKey = key;
  state.playerPos = { ...dungeon.start };
  state.currentMonster = null;
  // §9.1: la vida arranca al máximo al entrar a una mazmorra.
  state.playerHealth = getPlayerMaxHealth(state);

  const messages = [`Entrando a ${dungeon.displayName}... Vida al máximo.`];
  const boss = state.bosses.find(b => b.dungeon === key);
  if (boss && isBossAvailable(state, boss)) {
    // §5.2: aviso con `displayName` y comando copiable, nunca la clave interna.
    messages.push(`⚔️ ${bossDisplayName(boss)} te espera en ${dungeon.displayName}.`);
    messages.push(`   Escribí: explorar ${getDungeonAlias(dungeon)}`);
  }
  messages.push(renderMap(state));
  return { ok: true, messages };
}

export function exitDungeon(state: GameState): ActionResult {
  if (!state.inDungeon) {
    return { ok: false, messages: ['🗺️ No estás en una mazmorra. Escribí "mazmorras" para ver las disponibles.'] };
  }
  const exit = dungeonsExit(state);
  if (state.playerPos.x !== exit.x || state.playerPos.y !== exit.y) {
    return { ok: false, messages: ['No estás en la salida. La E está en el mapa; usá "mapa" para ubicarla.'] };
  }
  state.inDungeon = false;
  state.currentDungeonKey = null;
  state.currentMonster = null;
  state.currentBoss = null;
  resetDungeonHealth(state);
  state.playerHealth = getPlayerMaxHealth(state);
  return { ok: true, messages: ['Saliste de la mazmorra. Vida al máximo; solo los enemigos vivos vuelven a su vida máxima (los derrotados no reaparecen).'] };
}

export function renderMap(state: GameState): string {
  if (!state.inDungeon || !state.currentDungeonKey) return '';
  const map = getDungeonMap(state, state.currentDungeonKey);
  const lines: string[] = [];
  for (let y = 0; y < map.length; y++) {
    let row = '';
    for (let x = 0; x < map[y].length; x++) {
      row += x === state.playerPos.x && y === state.playerPos.y ? '@' : map[y][x];
    }
    lines.push(row);
  }
  lines.push('@ = Vos · M = Monstruo · B = Jefe · E = Salida · P = Entrada · # = Pared');
  if (state.currentMonster) {
    lines.push(`⚔️ En combate: ${state.currentMonster.name} · ${Math.max(0, state.currentMonster.health)}/${state.currentMonster.maxHealth} HP`);
  }
  if (state.currentBoss) {
    lines.push(`👑 Jefe: ${bossDisplayName(state.currentBoss)} · ${Math.max(0, state.currentBoss.health)}/${state.currentBoss.maxHealth} HP`);
  }
  const dungeonBoss = state.currentDungeonKey
    ? state.bosses.find(candidate => candidate.dungeon === state.currentDungeonKey)
    : undefined;
  if (dungeonBoss && !isBossDefeated(state, dungeonBoss.name) && !isBossAvailable(state, dungeonBoss)) {
    const missing = Math.max(0, dungeonBoss.spawnAt - state.totalCoffee);
    lines.push(`🔒 ${bossDisplayName(dungeonBoss)} aparece a los ${formatExact(dungeonBoss.spawnAt)} de café total (faltan ${formatExact(missing)}).`);
  }
  lines.push(`❤️ Vida: ${state.playerHealth}/${getPlayerMaxHealth(state)}`);
  return lines.join('\n');
}

const NO_DUNGEON = '⚔️ No estás en una mazmorra. Entrá con "explorar <mazmorra>".';
const WALL = '🧱 Pared. Probá "ir norte", "ir sur", "ir este" o "ir oeste".';
const NO_ADJACENT = '⚔️ No tenés ningún enemigo al lado. Caminá hacia un M o un B disponible y volvé a escribir "pelear".';

function formatExact(value: number): string {
  return Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// O21: los cooldowns se muestran en mm:ss, no en segundos crudos.
export function formatCooldownClock(totalMs: number): string {
  const seconds = Math.max(0, Math.ceil(Number.isFinite(totalMs) ? totalMs / 1000 : 0));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

function bossUnavailableMessage(boss: Boss, state: GameState): string {
  const missing = Math.max(0, boss.spawnAt - state.totalCoffee);
  return `👑 ${bossDisplayName(boss)} todavía no está disponible. Aparece a los ${formatExact(boss.spawnAt)} de café total; te faltan ${formatExact(missing)}.`;
}

type EncounterMode = 'engage' | 'encounter';

// Un solo camino para enganchar un enemigo, venga de `movePlayer` o de `pelear`.
// Devuelve null cuando no hay enemigo enganchable en la casilla (sin jefe o jefe ya derrotado).
function engageEnemyAt(state: GameState, x: number, y: number, mode: EncounterMode): ActionResult | null {
  const map = getDungeonMap(state, state.currentDungeonKey as string);
  const tile = map[y]?.[x];
  if (tile === 'M') {
    const dungeons = createDungeons();
    const monster = dungeons[state.currentDungeonKey as string].monsters['M'];
    const savedHealth = state.dungeonMonsterHealth[monsterKey(state.currentDungeonKey as string, x, y)];
    const health = typeof savedHealth === 'number' && savedHealth > 0 ? savedHealth : monster.health;
    state.currentMonster = { ...monster, health, x, y, maxHealth: monster.health };
    const message = mode === 'engage'
      ? `⚔️ Enganchaste a ${monster.name} (${health}/${monster.health} HP).`
      : `⚔️ Encontraste a ${monster.name}. Escribí "pelear" para atacar.`;
    return { ok: true, messages: [message] };
  }
  if (tile === 'B') {
    const boss = state.bosses.find(b => b.dungeon === state.currentDungeonKey);
    if (!boss || isBossDefeated(state, boss.name)) return null;
    if (!isBossAvailable(state, boss)) return { ok: false, messages: [bossUnavailableMessage(boss, state)] };
    state.currentBoss = { ...boss };
    const health = Math.max(0, boss.health);
    const message = mode === 'engage'
      ? `⚔️ Enganchaste a ${bossDisplayName(boss)} (${health}/${boss.maxHealth} HP).`
      : `⚔️ Encontraste a ${bossDisplayName(boss)}. Escribí "pelear" para atacar.`;
    const messages = [message];
    if (health < boss.maxHealth) messages.push(`⚠️ ${bossDisplayName(boss)} conserva ${health}/${boss.maxHealth} HP.`);
    return { ok: true, messages };
  }
  return null;
}

export function movePlayer(state: GameState, dx: number, dy: number): ActionResult {
  if (!state.inDungeon || !state.currentDungeonKey) {
    return { ok: false, messages: [NO_DUNGEON] };
  }
  const map = getDungeonMap(state, state.currentDungeonKey);
  const newX = state.playerPos.x + dx;
  const newY = state.playerPos.y + dy;
  if (newY < 0 || newY >= map.length || newX < 0 || newX >= map[0].length) {
    // §4.5 `wall`.
    return { ok: false, messages: [WALL] };
  }
  const tile = map[newY][newX];
  if (tile === '#') return { ok: false, messages: [WALL] };

  // No pisar una B bloqueada: quedaría tapada por @.
  if (tile === 'B') {
    const boss = state.bosses.find(candidate => candidate.dungeon === state.currentDungeonKey);
    if (boss && !isBossDefeated(state, boss.name) && !isBossAvailable(state, boss)) {
      return { ok: false, messages: [bossUnavailableMessage(boss, state)] };
    }
  }

  state.playerPos = { x: newX, y: newY };
  const messages: string[] = [];
  if (tile !== 'M') state.currentMonster = null;

  const encounter = engageEnemyAt(state, newX, newY, 'encounter');
  if (encounter) {
    messages.push(...encounter.messages);
  } else if (tile === 'B') {
    const boss = state.bosses.find(b => b.dungeon === state.currentDungeonKey);
    if (boss && isBossDefeated(state, boss.name)) {
      messages.push(`El lugar donde derrotaste a ${bossDisplayName(boss)}. Solo quedan recuerdos.`);
    }
  }

  if (tile === 'E' && !encounter) {
    messages.push('Estás en la salida. Escribí "salir" para irte.');
  }

  messages.push(renderMap(state));
  return { ok: true, messages };
}

function monsterKey(dungeonKey: string, x: number, y: number): string {
  return `${dungeonKey}:${x}:${y}`;
}

function dungeonsExit(state: GameState): { x: number; y: number } {
  const dungeons = createDungeons();
  const dungeon = state.currentDungeonKey ? dungeons[state.currentDungeonKey] : undefined;
  return dungeon ? dungeon.exit : { x: -1, y: -1 };
}

const ADJACENT_DIRS: ReadonlyArray<readonly [number, number]> = [[0, -1], [0, 1], [1, 0], [-1, 0]];

export function engageAdjacentEnemy(state: GameState): ActionResult {
  if (!state.inDungeon || !state.currentDungeonKey) {
    return { ok: false, messages: [NO_DUNGEON] };
  }
  if (state.currentMonster || state.currentBoss) {
    return { ok: true, messages: [] };
  }
  const map = getDungeonMap(state, state.currentDungeonKey);
  const { x, y } = state.playerPos;
  let blocked: ActionResult | null = null;
  for (const [dx, dy] of ADJACENT_DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (ny < 0 || ny >= map.length || nx < 0 || nx >= map[0].length) continue;
    const encounter = engageEnemyAt(state, nx, ny, 'engage');
    if (encounter?.ok) return encounter;
    if (encounter) blocked = encounter;
  }
  return blocked ?? { ok: false, messages: [NO_ADJACENT] };
}

export function fightMonster(state: GameState, now = Date.now()): ActionResult {
  const messages: string[] = [];
  if (!state.inDungeon) {
    return { ok: false, messages: [NO_DUNGEON] };
  }
  if (!state.currentMonster) {
    const engaged = engageAdjacentEnemy(state);
    if (!engaged.ok) return engaged;
    messages.push(...engaged.messages);
    if (state.currentBoss && !state.currentMonster) {
      const bossResult = fightBoss(state, now);
      return { ok: bossResult.ok, messages: [...messages, ...bossResult.messages] };
    }
    if (!state.currentMonster) return { ok: false, messages };
  }
  if (now - state.lastFightTime < FIGHT_COOLDOWN_MONSTER_MS) {
    const seconds = Math.ceil((FIGHT_COOLDOWN_MONSTER_MS - (now - state.lastFightTime)) / 1000);
    return { ok: false, messages: [...messages, `⏳ Podés atacar en ${seconds}s.`] };
  }
  const monster = state.currentMonster;
  const damage = getPlayerDamage(state, false);
  monster.health -= damage;
  state.lastFightTime = now;
  const dungeonKey = state.currentDungeonKey as string;
  const healthKey = monsterKey(dungeonKey, monster.x, monster.y);
  const remaining = Math.max(0, monster.health);
  state.dungeonMonsterHealth[healthKey] = remaining;
  const playerMax = getPlayerMaxHealth(state);
  messages.push(`⚔️ Atacás a ${monster.name}: -${damage} HP. Vos ${state.playerHealth}/${playerMax} · ${monster.name} ${remaining}/${monster.maxHealth}.`);

  if (monster.health <= 0) {
    state.coffee += monster.reward;
    state.totalCoffee += monster.reward;
    messages.push(`🏆 Derrotaste a ${monster.name}. +${monster.reward} café.`);
    const map = getDungeonMap(state, state.currentDungeonKey as string);
    map[monster.y][monster.x] = '.';
    delete state.dungeonMonsterHealth[healthKey];
    state.currentMonster = null;
    messages.push(renderMap(state));
    return { ok: true, messages };
  }

  const counter = getMonsterCounterDamage(state, dungeonKey);
  state.playerHealth = Math.max(0, state.playerHealth - counter);
  messages.push(`💥 ${monster.name} contraataca: -${counter} HP. Vos ${state.playerHealth}/${playerMax} · ${monster.name} ${remaining}/${monster.maxHealth}.`);
  if (state.playerHealth <= 0) {
    messages.push(...resolvePlayerDefeat(state, monster.name));
  } else if (state.playerHealth / playerMax < 0.3) {
    messages.push('⚠️ Vida baja: salí/curate.');
  }
  return { ok: true, messages };
}

export function fightBoss(state: GameState, now = Date.now()): ActionResult {
  const messages: string[] = [];
  if (!state.inDungeon) {
    return { ok: false, messages: [NO_DUNGEON] };
  }
  if (!state.currentBoss) {
    const engaged = engageAdjacentEnemy(state);
    if (!engaged.ok || !state.currentBoss) return engaged;
    messages.push(...engaged.messages);
  }
  if (now - state.lastFightTime < FIGHT_COOLDOWN_BOSS_MS) {
    const seconds = Math.ceil((FIGHT_COOLDOWN_BOSS_MS - (now - state.lastFightTime)) / 1000);
    return { ok: false, messages: [...messages, `⏳ Podés atacar en ${seconds}s.`] };
  }
  const boss = state.currentBoss;
  const damage = getPlayerDamage(state, true);
  boss.health = Math.max(0, boss.health - damage);
  state.lastFightTime = now;
  syncBossHealth(state, boss);
  const playerMax = getPlayerMaxHealth(state);
  messages.push(`⚔️ Atacás a ${bossDisplayName(boss)}: -${damage} HP. Vos ${state.playerHealth}/${playerMax} · ${bossDisplayName(boss)} ${boss.health}/${boss.maxHealth}.`);

  if (boss.health <= 0) {
    state.coffee += boss.reward;
    state.totalCoffee += boss.reward;
    if (!state.defeatedBosses.includes(boss.name)) state.defeatedBosses.push(boss.name);
    state.currentBoss = null;
    messages.push(`🏆 ¡Victoria! Derrotaste a ${bossDisplayName(boss)}. +${boss.reward} café.`);
    messages.push('Salí con "salir" para curarte.');
    if (state.playerHealth / getPlayerMaxHealth(state) < 0.3) messages.push('⚠️ Vida baja: salí/curate.');
    messages.push(...checkAchievements(state));
    return { ok: true, messages };
  }

  const counter = getBossCounterDamage(boss);
  state.playerHealth = Math.max(0, state.playerHealth - counter);
  messages.push(`💥 ${bossDisplayName(boss)} contraataca: -${counter} HP. Vos ${state.playerHealth}/${playerMax} · ${bossDisplayName(boss)} ${boss.health}/${boss.maxHealth}.`);
  if (state.playerHealth <= 0) {
    messages.push(...resolvePlayerDefeat(state, bossDisplayName(boss)));
  } else if (state.playerHealth / playerMax < 0.3) {
    messages.push('⚠️ Vida baja: salí/curate.');
  }
  return { ok: true, messages };
}

// El boss en pantalla es una copia: sincronizamos la vida con `state.bosses`
// para que el daño sobreviva a guardar/recargar.
function syncBossHealth(state: GameState, boss: Boss): void {
  const entry = state.bosses.find(b => b.name === boss.name);
  if (entry) entry.health = Math.max(0, boss.health);
}

// ── Feliz Jueves Mode ─────────────────────────────────────────────────
export function checkThursdayUnlock(state: GameState): string[] {
  if (!state.thursdayModeUnlocked && state.totalCoffee >= 100000 && state.defeatedBosses.length >= 6) {
    state.thursdayModeUnlocked = true;
    return [
      '🎉 ¡FELIZ JUEVES MODE DESBLOQUEADO!',
      'El imperio está a salvo, pero el reloj sigue marcando jueves.',
      'Escribí "jueves" para entrar al Jueves Eterno.'
    ];
  }
  return [];
}

// Mensaje de jueves bloqueado (design §4.1 / §4.5).
export function getThursdayLockedMessage(state: GameState): string[] {
  const missingBosses = Math.max(0, INITIAL_BOSSES.length - state.defeatedBosses.length);
  const missingCoffee = Math.max(0, Math.ceil(100000 - state.totalCoffee));
  return [
    '⏰ El Feliz Jueves se abre al derrotar a los 6 jefes y llegar a 100.000 de café total.',
    `Te faltan ${missingBosses} jefes y ${missingCoffee} café.`
  ];
}

// POS-3/POS-4: cada Jueves arranca con el evento fijo Mail del Jefe (180 ticks = 3 min).
const INITIAL_THURSDAY_EVENT = 'Mail del Jefe';

export function toggleThursday(state: GameState): ActionResult {
  if (!state.thursdayModeUnlocked) {
    return { ok: false, messages: getThursdayLockedMessage(state) };
  }
  if (state.thursdayTime === 0) {
    state.thursdayTime = THURSDAY_START;
    // POS-3 + O25: 20 FO iniciales, una sola vez. La marca persistida evita que
    // la migración de un save viejo los vuelva a otorgar.
    if (!state.initialFavorGranted) {
      addFavorOficina(state, INITIAL_FAVOR_OFICINA);
      state.initialFavorGranted = true;
    }
    const messages = [
      '⏰ FELIZ JUEVES MODE — 09:00',
      'Ancleto te mira desde su taza rota: "Excelente trabajo, campeón. Pero… ¿sabías que el jueves nunca termina?"',
      'Tenés 15 horas de oficina (30 minutos reales) para juntar 1.000 puntos de Buen Finde y llegar al finde.',
      'Arrancás con 20 de Favor de Oficina y el primer mail del jefe ya está en tu bandeja.',
      'Sobreviví las maldiciones, usá tu Favor de Oficina y no dejes eventos colgados.'
    ];
    messages.push(...triggerThursdayEvent(state, Math.random, INITIAL_THURSDAY_EVENT));
    return { ok: true, messages };
  }
  // Jueves ya activo: el panel completo de `jueves` muestra el detalle.
  return { ok: true, messages: [] };
}

export function getRequiredFridayPoints(state: GameState): number {
  return FRIDAY_THRESHOLDS[Math.min(state.fridayLevel, FRIDAY_THRESHOLDS.length - 1)];
}

// Jueves activo = reloj corriendo y sin Finde (§2.5): el Finde lo pausa y limpia los eventos,
// así que bendición, emergencia y compras puntuadas quedan bloqueadas mientras dura.
export function isThursdayActive(state: GameState): boolean {
  return state.thursdayModeUnlocked
    && !state.fridayUnlocked
    && state.thursdayTime > 0
    && state.thursdayTime < THURSDAY_END;
}

// Finde activo: mismo predicado para el panel y el HUD (incluye el borde de expiración,
// para que ambos coincidan mientras el tick no haya cerrado el Finde todavía).
export function isFridayActive(state: GameState, now = Date.now()): boolean {
  return state.fridayUnlocked && state.fridayEndTime > now;
}

function addThursdayPoints(state: GameState, points: number): void {
  if (points <= 0) return;
  state.buenFindePoints = Math.max(0, state.buenFindePoints + points);
  if (state.buenFindePoints > state.thursdayStats.bestPointsRecord) {
    state.thursdayStats.bestPointsRecord = state.buenFindePoints;
  }
}

// El tope de §2.5 se aplica sobre el FO ya sumado: ningún ingreso puede pasar de FO_MAX.
function addFavorOficina(state: GameState, amount: number): void {
  state.favorOficina = Math.min(FO_MAX, normalizeInteger(state.favorOficina) + amount);
}

// +250 por cada hora de juego completada: floor((reloj − 09:00) / 3600) contra lo ya pagado.
function scoreThursdayHours(state: GameState): void {
  const hoursTotal = Math.floor((THURSDAY_END - THURSDAY_START) / 3600);
  const hoursElapsed = Math.min(Math.floor((state.thursdayTime - THURSDAY_START) / 3600), hoursTotal);
  const pending = hoursElapsed - state.thursdayHoursScored;
  if (pending <= 0) return;
  state.thursdayHoursScored += pending;
  addThursdayPoints(state, pending * THURSDAY_HOUR_POINTS);
}

function eventEndMessage(event: ActiveEvent): string {
  const template = THURSDAY_EVENTS.find(t => t.name === event.name);
  return template ? template.onEnd : `✅ Terminó ${event.name}.`;
}

// Un tick del jueves: reloj +30 s de juego, expiraciones, horas, evento y cierre.
// El reloj se pausa durante el Buen Finde (design §2.1).
export function tickThursday(state: GameState, random: () => number = Math.random): string[] {
  if (!state.thursdayModeUnlocked || state.thursdayTime === 0) return [];
  if (state.fridayUnlocked) return [];
  const messages: string[] = [];
  state.thursdayTime += THURSDAY_TICK_SECONDS;
  // Se cuentan ticks reales (1 por tick); las duraciones de evento no se escalan (§2.4).
  state.thursdayStats.totalThursdayTime += 1;

  state.activeThursdayEvents = state.activeThursdayEvents.filter(event => {
    event.duration -= 1;
    if (event.duration > 0) return true;
    // Los puntos (y el FO de la maldición) se acreditan al expirar, nunca al empezar.
    addThursdayPoints(state, event.points ?? 0);
    if (event.type === 'curse') addFavorOficina(state, FO_PER_CURSE);
    messages.push(eventEndMessage(event));
    return false;
  });

  scoreThursdayHours(state);

  // 30 chequeos por jueves: 1.800 ticks / 60 (§2.4).
  if (state.thursdayStats.totalThursdayTime % THURSDAY_EVENT_CHECK_INTERVAL === 0 && random() < THURSDAY_EVENT_PROBABILITY) {
    messages.push(...triggerThursdayEvent(state, random));
  }

  if (state.thursdayTime >= THURSDAY_END) {
    messages.push(...completeThursday(state));
  }
  return messages;
}

// `forcedName` permite disparar un evento fijo (el Mail del Jefe inicial, POS-3/POS-4)
// reusando el mismo camino y la regla de máximo 1 activo por tipo (§2.4).
export function triggerThursdayEvent(
  state: GameState,
  random: () => number = Math.random,
  forcedName?: string
): string[] {
  let template: ThursdayEventDef | undefined;
  if (forcedName) {
    template = THURSDAY_EVENTS.find(candidate => candidate.name === forcedName);
  } else {
    const rand = random();
    let cumulative = 0;
    for (const candidate of THURSDAY_EVENTS) {
      cumulative += candidate.probability;
      if (rand <= cumulative) {
        template = candidate;
        break;
      }
    }
  }
  if (!template) return [];
  // Máximo 1 activo por tipo: el chequeo se descarta, no se reemplaza por otro (§2.4).
  if (state.activeThursdayEvents.some(event => event.name === template!.name)) return [];
  state.activeThursdayEvents.push({
    name: template.name,
    type: template.type,
    duration: template.duration,
    factor: template.factor,
    cooldownFactor: template.cooldownFactor,
    points: template.points
  });
  state.thursdayStats.eventsEncountered[template.name] = (state.thursdayStats.eventsEncountered[template.name] || 0) + 1;
  return [template.onStart];
}

export function completeThursday(state: GameState, now = Date.now()): string[] {
  state.thursdayStats.thursdaysSurvived += 1;
  const points = state.buenFindePoints;
  const required = getRequiredFridayPoints(state);
  addFavorOficina(state, FO_PER_THURSDAY);
  if (points >= required) {
    return unlockFriday(state, now);
  }
  // Fallo: arrastre del 30% y reloj a las 09:00; los eventos se limpian (§2.3).
  state.buenFindePoints = Math.floor(points * THURSDAY_POINT_RETENTION_RATIO);
  resetThursdayClock(state);
  return [
    `🕛 Se terminó el jueves. Juntaste ${points} de ${required} puntos.`,
    `Te quedan ${state.buenFindePoints} puntos de arrastre para el próximo intento.`,
    'El reloj vuelve a las 09:00. El jueves nunca termina.'
  ];
}

export function unlockFriday(state: GameState, now = Date.now()): string[] {
  const points = state.buenFindePoints;
  const required = getRequiredFridayPoints(state);
  state.fridayUnlocked = true;
  state.fridayLevel += 1;
  state.thursdayStats.fridaysUnlocked += 1;
  state.buenFindePoints = 0;
  addFavorOficina(state, FO_PER_FRIDAY);
  // §2.1: el reloj del jueves queda pausado donde cerró y sin eventos; el reset a las
  // 09:00 con 0 puntos lo hace `endFriday` (así no se reabre el jueves durante el Finde).
  state.activeThursdayEvents = [];
  state.fridayEndTime = now + FRIDAY_DURATION_MS;
  const messages = [
    '🎉 ¡BUEN FINDE DESBLOQUEADO!',
    `Cerraste el jueves con ${points} puntos (umbral ${required}). ${formatFridayLevel(state.fridayLevel)}.`,
    'Ahora sí: 10 minutos de ×3 CPS. Aprovechá.'
  ];
  // POS-2: el roguelike se abre al nivel 3 (una vez; el nivel solo sube de a uno).
  if (state.fridayLevel === ROGUELIKE_UNLOCK_FRIDAY_LEVEL) {
    messages.push('🎮 ¡ROGUELIKE DESBLOQUEADO! Escribí "rogue" para arrancar una partida de 5 eventos.');
  }
  messages.push(...checkPostGameCompletion(state));
  return messages;
}

function checkPostGameCompletion(state: GameState): string[] {
  if (!state.postGameCompleted && state.fridayLevel >= POST_GAME_COMPLETION_FRIDAY_LEVEL) {
    state.postGameCompleted = true;
    return [`🏆 ¡FELIZ JUEVES COMPLETADO! ${formatFridayLevel(state.fridayLevel)}.`];
  }
  return [];
}

export function endFriday(state: GameState): string[] {
  state.fridayUnlocked = false;
  state.fridayEndTime = 0;
  // §4.2: la línea "Café producido durante el finde" se omite (decisión de #41).
  const display = getFridayLevelDisplay(state.fridayLevel);
  const conserved = state.fridayLevel >= POST_GAME_COMPLETION_FRIDAY_LEVEL
    ? `Nivel máximo (${display}) conservado`
    : `El nivel ${display} se conserva`;
  const messages = [
    '⏰ Se terminó el Buen Finde. Vuelta al jueves.',
    `${conserved}.`
  ];
  return [...messages, ...resetThursday(state)];
}

export function resetThursday(state: GameState): string[] {
  // §2.3: después del Finde se vuelve a las 09:00 con 0 puntos; el 30% de retención
  // es solo para un jueves fallido (lo aplica completeThursday).
  state.buenFindePoints = 0;
  state.fridayEndTime = 0;
  resetThursdayClock(state);
  const messages = [
    `🔄 Nuevo jueves, 09:00. Arrastre: ${state.buenFindePoints} puntos.`,
    'Eventos limpios. A darle otra vez.'
  ];
  // POS-3/POS-4: cada nuevo Jueves (primer arranque o tras el Finde) trae el Mail del Jefe.
  messages.push(...triggerThursdayEvent(state, Math.random, INITIAL_THURSDAY_EVENT));
  return messages;
}

// Vuelve el reloj a las 09:00 sin tocar puntos ni nivel de Finde.
function resetThursdayClock(state: GameState): void {
  state.thursdayTime = THURSDAY_START;
  state.activeThursdayEvents = [];
  state.thursdayHoursScored = 0;
  state.thursdayUpgradesScored = 0;
}

export function getThursdayClock(state: GameState): string {
  const hours = Math.floor(state.thursdayTime / 3600) % 24;
  const minutes = Math.floor((state.thursdayTime % 3600) / 60);
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

// Duración legible en horas/minutos a partir de segundos.
function formatGameDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.ceil(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes.toString().padStart(2, '0')}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${seconds}s`;
}

// O17: el reloj del Jueves avanza 30 s de juego por cada segundo real,
// así que 1 h de juego = 2 min reales (15 h = 30 min). Redondea hacia arriba
// para no prometer menos tiempo del que queda.
export function formatRealMinutes(gameSeconds: number): string {
  const realMinutes = Math.max(1, Math.ceil(Math.max(0, gameSeconds) / 30 / 60));
  return `~${realMinutes} min reales`;
}

// O18: el nivel de Finde equivale a los Jueves exitosos (un Jueves fallido
// suma thursdaysSurvived pero no sube el nivel). El nivel interno puede pasar
// de 5: la visualización se topea sin tocar el conteo.
export function getFridayLevelDisplay(level: number): number {
  const numeric = Number.isFinite(level) ? Math.floor(level) : 0;
  return Math.min(POST_GAME_COMPLETION_FRIDAY_LEVEL, Math.max(0, numeric));
}

export function describeFridayLevel(level: number): string {
  const display = getFridayLevelDisplay(level);
  return `${display} Jueves exitoso${display === 1 ? '' : 's'}`;
}

// Etiqueta única de nivel para objetivo, panel, estado y HUD.
export function formatFridayLevel(level: number): string {
  const display = getFridayLevelDisplay(level);
  if (level >= POST_GAME_COMPLETION_FRIDAY_LEVEL) {
    return `Nivel máximo (${display}) · Finde de exhibición`;
  }
  return `Nivel ${display} de Finde (${describeFridayLevel(display)})`;
}

// Panel completo del Feliz Jueves (design §4.1). Copy exacto de Design.
export function getThursdayReport(state: GameState, now = Date.now()): string[] {
  if (!state.thursdayModeUnlocked) {
    return getThursdayLockedMessage(state);
  }

  const displayLevel = getFridayLevelDisplay(state.fridayLevel);
  const levelText = formatFridayLevel(state.fridayLevel);
  const fridayActive = isFridayActive(state, now);
  if (fridayActive) {
    // Design §4.1 (Finde activo): reloj pausado y sin eventos, panel de tres líneas.
    const remainingFriday = Math.max(0, Math.ceil((state.fridayEndTime - now) / 1000));
    const minutes = String(Math.floor(remainingFriday / 60)).padStart(2, '0');
    const seconds = String(remainingFriday % 60).padStart(2, '0');
    const conserved = state.fridayLevel >= POST_GAME_COMPLETION_FRIDAY_LEVEL
      ? `Nivel máximo (${displayLevel}) se conserva`
      : `El nivel ${displayLevel} se conserva`;
    return [
      `🍹 BUEN FINDE ACTIVO — CPS ×3 | quedan ${minutes}:${seconds}`,
      `Favor de Oficina: ${state.favorOficina}/${FO_MAX} | ${levelText}`,
      `Al terminar volvés al jueves a las 09:00 con 0 puntos. ${conserved}.`
    ];
  }

  const required = getRequiredFridayPoints(state);
  const remainingThursday = THURSDAY_END - state.thursdayTime;
  const lines: string[] = [
    `⏰ FELIZ JUEVES — ${getThursdayClock(state)} (faltan ${formatGameDuration(remainingThursday)} · ${formatRealMinutes(remainingThursday)})`,
    `Buen Finde: ${state.buenFindePoints}/${required} puntos | ${levelText}`,
    `Favor de Oficina: ${state.favorOficina}/${FO_MAX} — se gana +${FO_PER_CURSE} por maldición superada, +${FO_PER_THURSDAY} al cerrar el jueves y +${FO_PER_FRIDAY} extra si llegás al Finde.`
  ];

  lines.push('Eventos activos:');
  if (state.activeThursdayEvents.length) {
    for (const event of state.activeThursdayEvents) {
      const seconds = Math.max(0, event.duration);
      const minutes = Math.floor(seconds / 60);
      // Maldición: premio en puntos + FO al expirar. Bendición: sin premio (§4.1).
      const reward = event.type === 'curse'
        ? ` · al terminar: +${event.points ?? 0} pts +${FO_PER_CURSE} FO`
        : ' · al terminar: sin premio';
      lines.push(`• ${event.name} (${describeEventEffect(event)}) — quedan ${minutes} min ${seconds % 60} s${reward}`);
    }
  } else {
    lines.push('Ninguno. Aprovechá para producir.');
  }

  lines.push(
    state.fridayLevel >= POST_GAME_COMPLETION_FRIDAY_LEVEL
      ? 'Nivel máximo (5) · Finde de exhibición.'
      : `Próximo hito: nivel ${displayLevel + 1} (${describeFridayLevel(displayLevel + 1)}) con ${required} puntos.`
  );
  return lines;
}

function describeEventEffect(event: ActiveEvent): string {
  if (typeof event.factor === 'number') return `×${String(event.factor).replace('.', ',')} CPS`;
  if (typeof event.cooldownFactor === 'number') return `×${String(event.cooldownFactor).replace('.', ',')} cooldown de correo`;
  return 'sin efecto';
}

export function useBlessing(state: GameState): ActionResult {
  if (!isThursdayActive(state)) return { ok: false, messages: ['El Feliz Jueves Mode no está activo.'] };
  const activeBlessings = state.activeThursdayEvents.filter(event => event.name === 'Bendición').length;
  if (activeBlessings >= BLESSING_MAX_ACTIVE) {
    return { ok: false, messages: ['🙏 Ya hay una bendición activa. Esperá a que termine.'] };
  }
  if (state.favorOficina < BLESSING_COST_FO) {
    return {
      ok: false,
      messages: [`🙏 Necesitás ${BLESSING_COST_FO} de Favor de Oficina (tenés ${state.favorOficina}). Sobreviví maldiciones para ganarlo.`]
    };
  }
  state.favorOficina -= BLESSING_COST_FO;
  state.activeThursdayEvents.push({
    name: 'Bendición',
    type: 'blessing',
    duration: BLESSING_DURATION_S,
    factor: 2.0,
    points: 0
  });
  return {
    ok: true,
    messages: [`🙏 Bendición usada: ×2 CPS por 10 minutos. Favor de Oficina: ${state.favorOficina}/${FO_MAX}.`]
  };
}

// O19: tope de la emergencia. Es un rescate, no un atajo: nunca supera una
// fracción fija del umbral actual. No se usa el café faltante para el jefe
// porque la emergencia suma a `coffee`, no a `totalCoffee`, y cerca del jefe
// dejaría migajas (p. ej. 1 café por 20 FO).
function emergencyCreditCap(state: GameState): number {
  const nextBoss = getNextUndefeatedBoss(state);
  const threshold = nextBoss ? nextBoss.spawnAt : getActRange(getCurrentAct(state)).end;
  return Math.max(0, Math.floor(threshold * EMERGENCY_MAX_THRESHOLD_RATIO));
}

export function emergencyCoffee(state: GameState, now = Date.now()): ActionResult {
  if (!isThursdayActive(state)) return { ok: false, messages: ['El Feliz Jueves Mode no está activo.'] };
  if (now < state.emergencyCooldownUntil) {
    const remaining = state.emergencyCooldownUntil - now;
    return { ok: false, messages: [`⏳ El café de emergencia está en enfriamiento: ${formatCooldownClock(remaining)}.`] };
  }
  if (state.favorOficina < EMERGENCY_COST_FO) {
    return { ok: false, messages: [`☕ Necesitás ${EMERGENCY_COST_FO} de Favor de Oficina (tenés ${state.favorOficina}).`] };
  }
  state.favorOficina -= EMERGENCY_COST_FO;
  state.emergencyCooldownUntil = now + EMERGENCY_COOLDOWN_MS;
  const baseAmount = EMERGENCY_BASE_COFFEE + Math.floor(state.cps * EMERGENCY_CPS_WINDOW_S);
  const amount = Math.max(0, Math.min(baseAmount, emergencyCreditCap(state)));
  const capped = amount < baseAmount;
  // Rescate, no progreso: suma a `coffee` pero nunca a `totalCoffee` (§2.5).
  state.coffee += amount;
  return {
    ok: true,
    messages: [
      `☕ Café de emergencia: +${amount} café${capped ? ' (tope de rescate)' : ''}. Favor de Oficina: ${state.favorOficina}/${FO_MAX}.`
    ]
  };
}

// ── Roguelike post-postgame (design §3) ───────────────────────────────
function formatRogueText(template: string, vars: Record<string, number | string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key) => (key in vars ? String(vars[key]) : match));
}

function formatBonusPercent(bonus: number): string {
  return String(Math.round(bonus * 100));
}

function describeRogueOutcome(outcome?: RogueOutcomeDef): string {
  if (!outcome) return 'sin efecto';
  const parts: string[] = [];
  if (outcome.reserve !== 0) {
    parts.push(`${outcome.reserve > 0 ? '+' : '−'}${Math.abs(outcome.reserve)} RR`);
  }
  if (outcome.points !== 0) {
    parts.push(`${outcome.points > 0 ? '+' : '−'}${Math.abs(outcome.points)} PTS`);
  }
  return parts.length ? parts.join(' ') : 'sin cambios';
}

function describeRogueRisk(option: RogueOptionDef): string {
  const chance = Math.round((option.chance ?? 0) * 100);
  return `${chance}% ${describeRogueOutcome(option.good)} / ${100 - chance}% ${describeRogueOutcome(option.bad)}`;
}

// Presentación del evento en curso (§3.2, formato final de #41): encabezado 1-based,
// intro entre comillas, las dos opciones y la línea de Reserva/puntos al final.
export function describeRogueEvent(state: GameState): string[] {
  const event = ROGUE_EVENT_DEFS[state.roguelikeEventIndex];
  if (!event) return [];
  return [
    `🎮 Evento ${state.roguelikeEventIndex + 1}/${ROGUE_EVENTS} — ${event.name}`,
    `"${event.intro}"`,
    `Arriesgar (risk): ${event.risk.label} — ${describeRogueRisk(event.risk)}`,
    `Cubrirte (safe): ${event.safe.label} — ${describeRogueOutcome(event.safe.outcome)}`,
    `Reserva: ${state.roguelikeResource} | Puntos: ${state.roguelikeScore}`
  ];
}

export function enterRoguelikeMode(state: GameState, now = Date.now()): ActionResult {
  // POS-2: gate al nivel 3 de Finde, desacoplado de `postGameCompleted` (nivel 5).
  if (state.fridayLevel < ROGUELIKE_UNLOCK_FRIDAY_LEVEL) {
    return { ok: false, messages: [ROGUE_MESSAGES.locked] };
  }
  if (state.roguelikeModeActive) {
    return { ok: false, messages: [ROGUE_MESSAGES.active] };
  }
  if (now < state.roguelikeCooldownUntil) {
    return { ok: false, messages: [formatRogueText(ROGUE_MESSAGES.cooldown, { cooldown: formatCooldownClock(state.roguelikeCooldownUntil - now) })] };
  }
  // Entrar no paga bonus: solo incrementa `roguelikeRuns` (estadística) y abre la run (§3.3).
  state.roguelikeModeActive = true;
  state.roguelikeRuns += 1;
  state.roguelikeResource = ROGUE_START_RESERVE;
  state.roguelikeScore = 0;
  state.roguelikeEventIndex = 0;
  const messages = ROGUE_MESSAGES.opening.map(line => formatRogueText(line, { n: state.roguelikeRuns }));
  return { ok: true, messages: [...messages, ...describeRogueEvent(state)] };
}

// Cierra la run por cualquier motivo (victoria, derrota o retiro): no queda evento pendiente,
// así que el índice queda al final. `roguelikeModeActive` es el único gate para continuar.
// El evento que cortó una derrota se informa en el mensaje; el índice es un invariante de run
// cerrada (el harness E2E lee `roguelikeEventIndex` sobre una referencia viva del estado).
function closeRoguelikeRun(state: GameState): void {
  state.roguelikeModeActive = false;
  state.roguelikeEventIndex = ROGUE_EVENTS;
}

export function processRoguelikeEvent(
  state: GameState,
  risk: boolean,
  random: () => number = Math.random,
  now = Date.now()
): ActionResult {
  if (!state.roguelikeModeActive) return { ok: false, messages: [ROGUE_MESSAGES.noRun] };
  const event = ROGUE_EVENT_DEFS[state.roguelikeEventIndex];
  if (!event) return { ok: false, messages: [ROGUE_MESSAGES.noRun] };

  const option = risk ? event.risk : event.safe;
  const outcome = risk
    ? (random() < (option.chance ?? 0) ? option.good : option.bad)
    : option.outcome;
  if (!outcome) return { ok: false, messages: [ROGUE_MESSAGES.noRun] };

  // La Reserva es un recurso propio: nunca toca `coffee` ni `totalCoffee` (§3.1).
  state.roguelikeResource += outcome.reserve;
  state.roguelikeScore += outcome.points;
  state.roguelikeEventIndex += 1;
  const messages = [outcome.message];

  // Derrota inmediata si la Reserva llega a 0: la run se corta y no paga bonus (§3.1 / §3.3).
  if (state.roguelikeResource <= 0) {
    closeRoguelikeRun(state);
    state.roguelikeDefeats += 1;
    state.roguelikeCooldownUntil = now + ROGUE_DEFEAT_COOLDOWN_MS;
    return {
      ok: true,
      messages: [...messages, ...ROGUE_MESSAGES.defeat.map(line => formatRogueText(line, { evento: event.name }))]
    };
  }
  // La run se cierra sola al resolver el quinto evento con Reserva > 0.
  if (state.roguelikeEventIndex >= ROGUE_EVENTS) {
    return { ok: true, messages: [...messages, ...closeRoguelikeVictory(state)] };
  }
  return { ok: true, messages: [...messages, ...describeRogueEvent(state)] };
}

export function retireRoguelikeRun(state: GameState, now = Date.now()): ActionResult {
  if (!state.roguelikeModeActive) return { ok: false, messages: [ROGUE_MESSAGES.noRun] };
  // Retiro voluntario: 0 recompensa y cooldown de 10 min (§3.1 / §3.3).
  closeRoguelikeRun(state);
  state.roguelikeRetired += 1;
  state.roguelikeCooldownUntil = now + ROGUE_RETIRE_COOLDOWN_MS;
  return { ok: true, messages: [...ROGUE_MESSAGES.retire] };
}

// Cierra la run con victoria: es el único punto donde se paga el bonus permanente (§3.3).
// `{bonus}` es el % realmente aplicado tras el tope (puede ser 0); `{total}` el acumulado.
function closeRoguelikeVictory(state: GameState): string[] {
  closeRoguelikeRun(state);
  state.roguelikeWins += 1;
  const runBonus = state.roguelikeScore >= ROGUE_HIGH_SCORE
    ? ROGUE_WIN_BONUS + ROGUE_HIGH_SCORE_BONUS
    : ROGUE_WIN_BONUS;
  const before = Math.max(0, state.persistentBonuses.cps - 1);
  const total = Math.min(ROGUE_BONUS_CAP, before + runBonus);
  const applied = Math.max(0, total - before);
  state.persistentBonuses.cps = 1 + total;
  const bonusPercent = formatBonusPercent(applied);
  const messages = ROGUE_MESSAGES.victory.map(line => formatRogueText(line, {
    rr: state.roguelikeResource,
    pts: state.roguelikeScore,
    bonus: bonusPercent,
    total: formatBonusPercent(total)
  }));
  // D-P0-2: si el tope de +40% dejó esta victoria sin CPS (redondeado), se avisa explícitamente.
  if (bonusPercent === '0') messages.push(ROGUE_MESSAGES.capReached);
  return messages;
}

export function applyPermanentBonuses(state: GameState): void {
  state.persistentBonuses.cps = 1 + Math.min(ROGUE_BONUS_CAP, Math.max(0, state.persistentBonuses.cps - 1));
}

// ── Serialización ─────────────────────────────────────────────────────
export class InvalidSaveError extends Error {
  constructor(message = 'El save no tiene un formato válido.') {
    super(message);
    this.name = 'InvalidSaveError';
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

export function serializeState(state: GameState): string {
  return JSON.stringify(state);
}

// O26 round-trip: si el save ya trae un spawnAt legacy migrado (p. ej. 2.400),
// se conserva; cualquier otro valor se re-deriva de INITIAL_BOSSES.
function savedBossSpawnAt(savedBoss: Boss, base: Boss): number {
  const savedSpawnAt = typeof savedBoss.spawnAt === 'number' && Number.isFinite(savedBoss.spawnAt)
    ? savedBoss.spawnAt
    : base.spawnAt;
  const legacy = LEGACY_BOSS_SPAWN_AT[base.name];
  return legacy !== undefined && savedSpawnAt === legacy ? legacy : base.spawnAt;
}

export function deserializeState(jsonString: string): GameState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new InvalidSaveError('El guardado no es JSON válido.');
  }
  // O3: un save con forma inválida (array, número, null) no debe crashear ni
  // mezclarse con el estado por defecto. El servicio lo trata como corrupto.
  if (!isPlainObject(parsed)) {
    throw new InvalidSaveError('El guardado no tiene forma de objeto.');
  }
  const saved = parsed as Record<string, unknown>;
  const defaults = createInitialState();
  const savedUpgrades = isPlainObject(saved.upgrades) ? (saved.upgrades as Record<string, Upgrade>) : null;
  const savedBosses = Array.isArray(saved.bosses)
    ? (saved.bosses as unknown[]).filter(isPlainObject) as unknown as Boss[]
    : [];
  const state: GameState = {
    ...defaults,
    ...(saved as Partial<GameState>),
    upgrades: savedUpgrades ? { ...defaults.upgrades, ...savedUpgrades } : { ...defaults.upgrades },
    achievements: stringArray(saved.achievements),
    defeatedBosses: stringArray(saved.defeatedBosses),
    // El roster siempre sale de INITIAL_BOSSES: un save con jefes faltantes o
    // desconocidos no puede acortar la campaña.
    bosses: defaults.bosses.map(base => {
      const savedBoss = savedBosses.find(candidate => candidate?.name === base.name);
      if (!savedBoss) return { ...base };
      return {
        ...base,
        spawnAt: savedBossSpawnAt(savedBoss, base),
        health: Math.min(Math.max(normalizeInteger(savedBoss.health, base.maxHealth), 0), base.maxHealth)
      };
    }),
    activeThursdayEvents: Array.isArray(saved.activeThursdayEvents) ? saved.activeThursdayEvents : [],
    thursdayStats: isPlainObject(saved.thursdayStats) ? (saved.thursdayStats as unknown as ThursdayStats) : defaults.thursdayStats,
    dungeonMaps: isPlainObject(saved.dungeonMaps) ? (saved.dungeonMaps as Record<string, string[][]>) : defaults.dungeonMaps,
    dungeonMonsterHealth: isPlainObject(saved.dungeonMonsterHealth) ? (saved.dungeonMonsterHealth as Record<string, number>) : defaults.dungeonMonsterHealth,
    persistentBonuses: isPlainObject(saved.persistentBonuses) ? (saved.persistentBonuses as { cps: number }) : defaults.persistentBonuses
  };
  // O27: un `currentBoss`/`currentMonster` con forma inválida se descarta.
  if (state.currentBoss && !isPlainObject(state.currentBoss)) state.currentBoss = null;
  if (state.currentMonster && !isPlainObject(state.currentMonster)) state.currentMonster = null;
  if (state.currentBoss) {
    const base = INITIAL_BOSSES.find(candidate => candidate.name === state.currentBoss!.name);
    if (base) state.currentBoss = { ...base, health: state.currentBoss.health };
    else state.currentBoss = null;
  }
  // Balance: los campos estáticos de cada boss (spawnAt/maxHealth/dungeon/act/
  // displayName) ya se derivaron una sola vez desde INITIAL_BOSSES arriba,
  // conservando y clampeando la vida del save.
  if (state.currentBoss) {
    const base = INITIAL_BOSSES.find(candidate => candidate.name === state.currentBoss!.name);
    if (base) {
      state.currentBoss = {
        ...base,
        health: Math.min(
          Math.max(normalizeInteger(state.currentBoss.health, base.maxHealth), 0),
          base.maxHealth
        )
      };
    }
  }
  // MID-4: un save dentro de una mazmorra se restaura (inDungeon/posición/monstruo/jefe).
  if (state.inDungeon) {
    const map = state.currentDungeonKey ? state.dungeonMaps[state.currentDungeonKey] : undefined;
    const x = state.playerPos?.x ?? -1;
    const y = state.playerPos?.y ?? -1;
    if (!map || map[y]?.[x] === undefined) {
      state.inDungeon = false;
      state.currentDungeonKey = null;
      state.currentMonster = null;
      state.currentBoss = null;
    } else if (state.currentMonster) {
      const monster = state.currentMonster;
      if (map[monster.y]?.[monster.x] !== 'M') state.currentMonster = null;
    }
  }
  // Migración v6 → v7: un save sin `worked` lo deriva de café/máquina.
  if (typeof saved.worked !== 'boolean') {
    state.worked = state.totalCoffee > 0 || (state.upgrades?.upgrade1?.owned ?? 0) > 0;
  }
  validateGameValues(state);
  // §9.1/MID-1: al cargar no se cura en medio de una mazmorra (evita heal-cheese);
  // fuera de mazmorra, la vida arranca al máximo.
  if (!state.inDungeon) {
    state.playerHealth = getPlayerMaxHealth(state);
  }
  // Migración: recalcular índice de diálogo desde el progreso real.
  state.currentDialogueIndex = getLatestDialogueIndex(state);
  return state;
}
