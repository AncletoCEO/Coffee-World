// Procesador de comandos de la terminal CLI. Puro respecto del DOM.
import {
  DIALOGUES,
  INITIAL_UPGRADES,
  POST_GAME_COMPLETION_FRIDAY_LEVEL,
  ROGUELIKE_UNLOCK_FRIDAY_LEVEL,
  UPGRADE_ALIASES,
  DEV_SECRET,
  BOSS_COUNTER_BASE,
  BOSS_COUNTER_PER_ACT,
  actByNumber,
  bossDisplayName,
  findDungeonKey,
  type Boss,
  getDungeonAlias,
  getDungeonByKey,
  getDungeonList,
  normalizeText,
  type Upgrade
} from './content';
import {
  GameState,
  ActionResult,
  buyUpgrade,
  calculateEffectiveCPS,
  checkAchievements,
  checkThursdayUnlock,
  describeRogueEvent,
  donate,
  emergencyCoffee,
  enterDungeon,
  enterRoguelikeMode,
  exitDungeon,
  fightBoss,
  fightMonster,
  formatFridayLevel,
  getActProgress,
  getCpsMultiplier,
  getCurrentAct,
  getPendingBoss,
  getPlayerDamage,
  getPlayerMaxHealth,
  getRequiredFridayPoints,
  getThursdayClock,
  getThursdayReport,
  getUpgradeCost,
  isBossAvailable,
  isBossDefeated,
  isCampaignComplete,
  isDungeonUnlocked,
  isFridayActive,
  isThursdayActive,
  isUpgradeLockedByAct,
  movePlayer,
  processRoguelikeEvent,
  renderMap,
  retireRoguelikeRun,
  sendMail,
  serializeState,
  tickThursday,
  toggleThursday,
  useBlessing,
  validateGameValues,
  work
} from './game-engine';
import { buildObjective } from '../terminal/objective';

export interface CommandContext {
  devMode: boolean;
  now: number;
  random: () => number;
  // Devuelve si hay una partida guardada; si está y da false, "load" no miente.
  hasSave?: () => boolean;
  // O27: importación de un save desde el servicio (el motor sigue puro).
  importState?: (raw: string) => boolean;
  // Historial de comandos que la terminal pasa para `history`/`historial` (§9.3).
  history?: readonly string[];
}

export interface CommandResult {
  messages: string[];
  devMode?: boolean;
  save?: boolean;
  // O9: `guardar` escribe el slot dedicado de checkpoint, no el autosave.
  checkpoint?: boolean;
  load?: boolean;
  // O9 final: `cargar auto|checkpoint` fuerza un slot; sin target se usa el checkpoint si existe.
  loadSlot?: 'auto' | 'checkpoint';
  reset?: boolean;
  // `clear`/`limpiar`: la terminal vacía el scrollback cuando llega en true.
  clearLog?: boolean;
}

const EMPTY: CommandResult = { messages: [] };

// ── Alias y normalización (design §9.3) ───────────────────────────────
// Una sola normalización para comando, target, dirección, mazmorra y mejora:
// minúsculas, sin tildes, espacios colapsados y `trim` (`bendición` == `bendicion`).
export const CANONICAL_COMMANDS: readonly string[] = [
  'help', 'status', 'buy', 'list', 'boss', 'save', 'load', 'reset', 'story',
  'explore', 'go', 'exit', 'map', 'dungeons', 'mail', 'work', 'donate', 'fight',
  'jueves', 'thursday', 'blessing', 'emergency', 'rogue', 'risk', 'safe', 'endrun',
  'fixnan', 'credits', 'clear', 'history', 'exportar', 'importar'
];

// Tabla cerrada de alias de §9.3. El alias ES es el recomendado; el EN es el canónico.
export const COMMAND_ALIASES: Readonly<Record<string, string>> = {
  ayuda: 'help',
  comandos: 'help',
  estado: 'status',
  stats: 'status',
  comprar: 'buy',
  compra: 'buy',
  jefe: 'boss',
  guardar: 'save',
  guarda: 'save',
  cargar: 'load',
  carga: 'load',
  reiniciar: 'reset',
  resetear: 'reset',
  explorar: 'explore',
  entrar: 'explore',
  ir: 'go',
  mover: 'go',
  salir: 'exit',
  mapa: 'map',
  mazmorras: 'dungeons',
  correo: 'mail',
  trabajar: 'work',
  laburar: 'work',
  donar: 'donate',
  donacion: 'donate',
  pelear: 'fight',
  atacar: 'fight',
  bendicion: 'blessing',
  emergencia: 'emergency',
  thursday: 'jueves',
  roguelike: 'rogue',
  incursion: 'rogue',
  arriesgar: 'risk',
  riesgo: 'risk',
  cubrir: 'safe',
  cubrirse: 'safe',
  seguro: 'safe',
  retirarse: 'endrun',
  terminar: 'endrun',
  limpiar: 'clear',
  historial: 'history',
  historia: 'story',
  creditos: 'credits',
  reparar: 'fixnan',
  export: 'exportar',
  import: 'importar'
};

// Índice de comandos para el autocompletado: canónicos + alias ES + `list` desnudo.
export const COMMAND_NAMES: readonly string[] = [
  ...new Set([...CANONICAL_COMMANDS, ...Object.keys(COMMAND_ALIASES), 'lista', 'listar', 'mejoras', 'logros'])
].sort((left, right) => left.localeCompare(right, 'es'));

const DIRECTIONS: Readonly<Record<string, readonly [number, number]>> = {
  north: [0, -1], norte: [0, -1], n: [0, -1],
  south: [0, 1], sur: [0, 1], s: [0, 1],
  east: [1, 0], este: [1, 0], e: [1, 0],
  west: [-1, 0], oeste: [-1, 0], o: [-1, 0]
};

const BAD_DIRECTION = '🧭 Movete con "ir norte", "ir sur", "ir este" o "ir oeste".';

interface ResolvedCommand {
  command: string;
  target: string;
}

// `list`, `lista` y `listar` son el mismo comando; `mejoras` y `logros` solos
// equivalen a `lista mejoras` y `lista logros`.
function resolveCommand(input: string): ResolvedCommand {
  const parts = input.split(' ');
  const head = parts[0];
  const rest = parts.slice(1).join(' ');
  if (head === 'list' || head === 'lista' || head === 'listar') return { command: 'list', target: rest };
  if (head === 'mejoras' || head === 'logros') return { command: 'list', target: head };
  return { command: COMMAND_ALIASES[head] ?? head, target: rest };
}

function resolveLoadSlot(target: string): 'auto' | 'checkpoint' | undefined {
  if (!target) return undefined;
  if (target === 'checkpoint') return 'checkpoint';
  if (target === 'auto' || target === 'autosave' || target === 'autoguardado') return 'auto';
  return undefined;
}

function isAchievementsTarget(target: string): boolean {
  return target === 'achievements' || target === 'logros';
}

function isUpgradesTarget(target: string): boolean {
  return target === 'upgrades' || target === 'mejoras';
}

function merge(action: ActionResult, extra: Partial<CommandResult> = {}): CommandResult {
  return { messages: action.messages, ...extra };
}

export function runCommand(state: GameState, rawInput: string, ctx: CommandContext): CommandResult {
  if (!rawInput.trim()) return EMPTY;

  // O27: el JSON de importación no pasa por `normalizeText` (se destruiría).
  const importMatch = /^(?:importar|import)\s+([\s\S]+)$/i.exec(rawInput.trim());
  if (importMatch) {
    if (!ctx.importState) return { messages: ['📥 La importación no está disponible acá.'] };
    const imported = ctx.importState(importMatch[1].trim());
    return {
      messages: [imported
        ? '📥 Partida importada y guardada.'
        : '❌ No pude importar: el guardado no es válido o no se pudo guardar (¿otra pestaña tiene el guardado?).']
    };
  }

  const input = normalizeText(rawInput);
  if (!input) return EMPTY;

  if (input === DEV_SECRET) {
    return { messages: ['🔧 MODO DESARROLLO ACTIVADO. Escribí "devhelp".'], devMode: true };
  }

  let { command, target } = resolveCommand(input);
  if (state.inDungeon && DIRECTIONS[command]) {
    target = command;
    command = 'go';
  }

  if (ctx.devMode) {
    const dev = runDevCommand(state, command, target, ctx);
    if (dev) return dev;
  }

  switch (command) {
    case 'help': return help(state, target, ctx.devMode);
    case 'status': return status(state, ctx.now);
    case 'buy': return buy(state, target);
    case 'list': return list(state, target);
    case 'boss': return boss(state);
    // `save` se mantiene por compatibilidad de la API del comando; el servicio
    // prioriza `checkpoint` para escribir el slot dedicado (O9).
    case 'save': return { messages: ['💾 Checkpoint guardado. El autoguardado sigue activo.'], save: true, checkpoint: true };
    case 'load': {
      const loadSlot = resolveLoadSlot(target);
      if (target && !loadSlot) {
        return { messages: [`❓ No conozco el guardado "${target}". Usá "cargar", "cargar auto" o "cargar checkpoint".`] };
      }
      if (ctx.hasSave && !ctx.hasSave()) {
        return { messages: ['💾 Todavía no hay ningún guardado. El juego guarda solo cada 15 segundos.'] };
      }
      // El banner lo arma el servicio después de cargar, para mostrar el guardado y no el estado previo.
      return { messages: [], load: true, ...(loadSlot ? { loadSlot } : {}) };
    }
    case 'exportar':
      return { messages: [serializeState(state), '📤 Copiá el JSON y recuperalo con "importar <json>".'] };
    case 'importar':
      return { messages: ['📥 Falta el guardado. Usá "importar <json>" con el JSON exportado.'] };
    case 'reset': return reset(target);
    case 'story': return story(state, target);
    case 'explore': return explore(state, target);
    case 'go': return go(state, target);
    case 'exit': return exitDungeon(state);
    case 'map': return map(state);
    case 'dungeons': return dungeons(state);
    case 'mail': return merge(sendMail(state, ctx.now), { save: true });
    case 'work': return merge(work(state, ctx.now), { save: true });
    case 'donate': return merge(donate(state, ctx.now), { save: true });
    case 'fight': return fight(state, ctx);
    case 'jueves': {
      const toggled = toggleThursday(state);
      const messages = [...toggled.messages];
      if (toggled.ok) messages.push(...getThursdayReport(state, ctx.now));
      return { messages, save: true };
    }
    case 'blessing': return merge(useBlessing(state), { save: true });
    case 'emergency': return merge(emergencyCoffee(state, ctx.now), { save: true });
    case 'rogue':
    case 'buenf': {
      const result = enterRoguelikeMode(state, ctx.now);
      const messages = [...result.messages];
      // Review #39: con una run activa, además del aviso se re-emite el evento en curso.
      if (!result.ok && state.roguelikeModeActive) messages.push(...describeRogueEvent(state));
      return { messages, save: true };
    }
    case 'risk': return merge(processRoguelikeEvent(state, true, ctx.random, ctx.now), { save: true });
    case 'safe': return merge(processRoguelikeEvent(state, false, ctx.random, ctx.now), { save: true });
    case 'endrun': return merge(retireRoguelikeRun(state, ctx.now), { save: true });
    case 'clear': return { messages: ['🧹 Pantalla limpia. Limpiar no borra ni guarda la partida; el autoguardado sigue.'], clearLog: true };
    case 'history': return history(ctx.history ?? []);
    case 'fixnan': {
      const fixed = validateGameValues(state);
      return {
        messages: [fixed > 0 ? `🔧 Se corrigieron ${fixed} valores.` : 'Valores verificados, todo en orden.'],
        save: true
      };
    }
    case 'credits': return credits(state);
    default: {
      const typed = rawInput.trim().split(/\s+/)[0].toLowerCase();
      const suggestion = suggestCommand(typed);
      if (suggestion) {
        return { messages: [`❓ No conozco "${typed}". ¿Quisiste decir "${suggestion.display}"? Escribí "ayuda" para ver todos los comandos.`] };
      }
      return { messages: [`❓ No conozco "${typed}". Escribí "ayuda" para ver todos los comandos.`] };
    }
  }
}

// Partida cargada (§4.6): texto corto, sin repetir la bienvenida ni el objetivo
// inicial. O9: distingue si se restauró el checkpoint de `guardar` o el autosave.
export function describeLoadedGame(state: GameState, source: 'auto' | 'checkpoint' = 'auto'): string[] {
  const act = getCurrentAct(state);
  const heading = source === 'checkpoint' ? '💾 Checkpoint recargado.' : '💾 Autoguardado recargado.';
  return [
    `${heading} Café: ${Math.floor(state.coffee)} · CPS: ${Math.floor(state.cps)} · Acto ${act}: ${actByNumber(act).name}.`,
    'Escribí "estado" para el detalle o "ayuda" para los comandos.'
  ];
}

// ── Ayuda por capas (deck §8) ─────────────────────────────────────────
const HELP_START: readonly string[] = [
  '1. trabajar (work)               — ganá café a mano (cada 5 s)',
  '2. comprar maquina               — tu primera máquina: +1 CPS (10 café)',
  '3. estado (status)               — café disponible, total, CPS, vida y acto',
  '4. explorar sala de reuniones    — entrá a la primera mazmorra',
  '5. pelear                        — atacá al enemigo que tenés al lado',
  '6. ayuda <comando>               — explicación de un comando puntual',
  '   Tip: "correo" suma desde 50 café cada 2 min; es el mejor ingreso temprano.',
  '   Guardado: hay autoguardado; "guardar" crea un checkpoint',
  '   y "cargar" lo recupera. "cargar auto" trae el autoguardado',
  '   más reciente; "cargar checkpoint" trae el checkpoint.',
  '   "reiniciar" pide confirmación.'
];

const HELP_GLOSSARY: readonly string[] = [
  'CPS: café por segundo que juntás automáticamente.',
  'Café disponible: lo que tenés para gastar ahora.',
  'Total juntado: todo el café que juntaste desde el inicio; no baja cuando comprás.',
  'Carisma: sube tu daño y tu vida máxima.',
  'Fuerza Cafetera: sube tu daño y tu vida máxima.',
  'Acto: etapa de la historia; avanza cuando derrotás al jefe.',
  'Nivel de Finde: cuántos Jueves exitosos tuviste; el nivel 3 abre el roguelike.',
  'café/punto: cuánto café cuesta cada punto de mejora (más bajo, mejor).',
  '★: la mejor relación café/punto de la lista.'
];

type HelpGroup = 'thursday' | 'roguelike' | 'credits';

interface HelpEntry {
  // Claves ya resueltas: comando canónico, o `list <target>` resuelto.
  keys: readonly string[];
  label: string;
  usage: string;
  text: string;
  // Texto largo solo para `ayuda <comando>` (p. ej. SAVE-04 en guardar/cargar).
  helpText?: string;
  // Condición propia de `ayuda <comando>` cuando está bloqueado.
  condition?: string;
  group?: HelpGroup;
}

const HELP_ENTRIES: readonly HelpEntry[] = [
  { keys: ['help'], label: 'ayuda', usage: 'ayuda <comando>', text: 'Ayuda de un comando puntual.' },
  { keys: ['status'], label: 'estado', usage: 'estado (status)', text: 'Café disponible, total juntado, CPS, vida, acto y jefes.' },
  { keys: ['buy'], label: 'comprar', usage: 'comprar <mejora> (buy)', text: 'Comprá una mejora. Ejemplo: "comprar maquina". El costo sube 15% por unidad.' },
  { keys: ['list upgrades'], label: 'lista mejoras', usage: 'lista mejoras', text: 'Efecto, cantidad, costo y café/punto de cada mejora.' },
  { keys: ['list achievements'], label: 'lista logros', usage: 'lista logros', text: 'Logros desbloqueados.' },
  { keys: ['story'], label: 'historia', usage: 'historia [N] (story)', text: 'Diálogos desbloqueados; "historia N" lee uno.' },
  { keys: ['boss'], label: 'jefe', usage: 'jefe (boss)', text: 'Jefe activo o el próximo, con su mazmorra.' },
  { keys: ['save'], label: 'guardar', usage: 'guardar (save)', text: 'Guardá un checkpoint del punto actual.', helpText: '💾 "guardar" escribe un checkpoint aparte del autoguardado. "cargar" carga ese checkpoint si existe; si no, el autoguardado. "cargar auto" y "cargar checkpoint" fuerzan un slot. El juego también guarda solo cada 15 s, al ocultar la pestaña y al cerrarla.' },
  { keys: ['load'], label: 'cargar', usage: 'cargar [auto|checkpoint] (load)', text: 'Recargá el checkpoint o el autoguardado.', helpText: '💾 "cargar" recupera el checkpoint de "guardar" si existe; si no hay, el autoguardado. "cargar auto" o "cargar checkpoint" fuerzan uno. El autoguardado corre cada 15 s, al ocultar la pestaña y al cerrarla.' },
  { keys: ['reset'], label: 'reiniciar', usage: 'reiniciar (reset)', text: 'Borrá la partida y empezar de cero. Pide confirmación.' },
  { keys: ['clear'], label: 'limpiar', usage: 'limpiar (clear)', text: 'Limpiá solo la pantalla: no borra ni guarda la partida; el autoguardado sigue.' },
  { keys: ['history'], label: 'historial', usage: 'historial (history)', text: 'Comandos usados, numerados.' },
  { keys: ['explore'], label: 'explorar', usage: 'explorar <mazmorra>', text: 'Entrá a una mazmorra. Ejemplo: "explorar sala de reuniones".' },
  { keys: ['go'], label: 'ir', usage: 'ir norte / sur / este / oeste', text: 'Movete dentro de la mazmorra. Moverte no te hace daño.' },
  { keys: ['exit'], label: 'salir', usage: 'salir', text: 'Salí de la mazmorra. Solo en la E; reinicia el combate: solo los enemigos vivos vuelven a su vida máxima (los derrotados no reaparecen).' },
  { keys: ['map'], label: 'mapa', usage: 'mapa', text: 'Mirá el mapa de la mazmorra.' },
  { keys: ['dungeons'], label: 'mazmorras', usage: 'mazmorras (dungeons)', text: 'Mazmorras con estado y jefe.' },
  { keys: ['mail'], label: 'correo', usage: 'correo (mail)', text: 'Mandá un correo por café (cada 2 min).' },
  { keys: ['work'], label: 'trabajar', usage: 'trabajar (work)', text: 'Ganá café a mano (cada 5 s).' },
  { keys: ['donate'], label: 'donar', usage: 'donar (donate)', text: 'Doná 100 café por +25% de CPS durante 90 s.' },
  { keys: ['fight'], label: 'pelear', usage: 'pelear', text: 'Atacá al enemigo que tenés al lado.' },
  { keys: ['jueves'], label: 'jueves', usage: 'jueves (thursday)', text: 'Activá o consultá el Feliz Jueves.', helpText: 'Activá o consultá el Feliz Jueves. Acciones clave: "bendicion" (×2 CPS por 10 min), "emergencia" (café de rescate acotado) y "rogue" (roguelike al llegar al nivel 3 de Finde). El panel muestra reloj, puntos del Finde, Favor de Oficina y eventos activos.', group: 'thursday' },
  { keys: ['blessing'], label: 'bendicion', usage: 'bendicion (blessing)', text: 'Gastá 30 de Favor de Oficina en ×2 CPS por 10 min.', condition: '🔒 Bendición y emergencia — dentro del Feliz Jueves.', group: 'thursday' },
  { keys: ['emergency'], label: 'emergencia', usage: 'emergencia', text: 'Gastá 20 de Favor de Oficina en café inmediato (cada 5 min).', condition: '🔒 Bendición y emergencia — dentro del Feliz Jueves.', group: 'thursday' },
  { keys: ['rogue'], label: 'roguelike', usage: 'roguelike (rogue)', text: 'Iniciá una partida de 5 eventos.', helpText: '🎮 "rogue" inicia una run de 5 eventos con 80 de Reserva. Acciones clave: "risk" (arriesgar), "safe" (cubrirte gastando Reserva) y "endrun" (retirarte sin recompensa, con espera de 10 min).', group: 'roguelike' },
  { keys: ['risk'], label: 'arriesgar', usage: 'arriesgar (risk)', text: 'Resolvé el evento actual arriesgando Reserva.', group: 'roguelike' },
  { keys: ['safe'], label: 'cubrir', usage: 'cubrir (safe)', text: 'Resolvé el evento actual con la opción segura. Suele gastar Reserva; la única que recupera es "Cobrar el favor" (+10 de Reserva).', group: 'roguelike' },
  { keys: ['endrun'], label: 'retirarse', usage: 'retirarse (endrun)', text: 'Abandoná la partida sin recompensa (cada 10 min).', group: 'roguelike' },
  { keys: ['credits'], label: 'creditos', usage: 'creditos', text: 'Mirá los créditos al terminar la historia.', group: 'credits' },
  { keys: ['fixnan'], label: 'reparar', usage: 'reparar (fixnan)', text: 'Normalizá valores inválidos.' },
  { keys: ['exportar'], label: 'exportar', usage: 'exportar (export)', text: 'Mostrá el guardado como JSON para copiarlo.' },
  { keys: ['importar'], label: 'importar', usage: 'importar <json> (import)', text: 'Cargá un guardado exportado.' }
];


function creditsUnlocked(state: GameState): boolean {
  return state.totalCoffee >= 100000 && state.defeatedBosses.length >= 6;
}

function groupBlocked(group: HelpGroup, state: GameState): boolean {
  if (group === 'thursday') return !state.thursdayModeUnlocked;
  if (group === 'roguelike') return state.fridayLevel < ROGUELIKE_UNLOCK_FRIDAY_LEVEL;
  return !creditsUnlocked(state);
}

function blockedCondition(group: HelpGroup): string {
  if (group === 'thursday') return '🔒 Feliz Jueves — al derrotar a los 6 jefes y juntar 100.000 café.';
  if (group === 'roguelike') return '🔒 Roguelike — al llegar al nivel 3 de Finde (3 Jueves exitosos).';
  return '🔒 Créditos — al derrotar a los 6 jefes y llegar a 100.000 café.';
}

function blockedLines(state: GameState): string[] {
  const groups = new Set<HelpGroup>();
  for (const entry of HELP_ENTRIES) {
    if (entry.group && groupBlocked(entry.group, state)) groups.add(entry.group);
  }
  const lines: string[] = [];
  for (const group of ['thursday', 'roguelike', 'credits'] as const) {
    if (!groups.has(group)) continue;
    if (group === 'thursday') {
      lines.push(blockedCondition('thursday'));
      lines.push('🔒 Bendición y emergencia — dentro del Feliz Jueves.');
    } else {
      lines.push(blockedCondition(group));
    }
  }
  return lines;
}

function help(state: GameState, target: string, devMode: boolean): CommandResult {
  if (target === 'todo' || target === 'completo') return helpFull(state, devMode);
  if (target) {
    const entry = findHelpEntry(target);
    if (!entry) return { messages: [`❓ No conozco "${target}". Escribí "ayuda" para ver los comandos.`] };
    const messages = [entry.helpText ?? entry.text];
    if (entry.group && groupBlocked(entry.group, state)) messages.push(entry.condition ?? blockedCondition(entry.group));
    return { messages };
  }

  const lines: string[] = ['=== EMPEZAR ACÁ ===', ...HELP_START, '', 'Escribí "ayuda todo" para el catálogo completo.'];
  if (devMode) lines.push('=== DEV ===', 'devhelp - Comandos de desarrollo');
  return { messages: lines };
}

function helpFull(state: GameState, devMode: boolean): CommandResult {
  const blocked = blockedLines(state);
  const lines: string[] = [];
  if (blocked.length) lines.push('=== PRÓXIMAMENTE ===', ...blocked, '');
  lines.push('=== GLOSARIO ===', ...HELP_GLOSSARY, '', '=== CATÁLOGO ===');
  for (const entry of HELP_ENTRIES) lines.push(`${entry.usage} — ${entry.text}`);
  if (devMode) lines.push('=== DEV ===', 'devhelp - Comandos de desarrollo');
  return { messages: lines };
}

function findHelpEntry(target: string): HelpEntry | undefined {
  const { command, target: rest } = resolveCommand(target);
  let key = command;
  if (command === 'list') key = isAchievementsTarget(rest) ? 'list achievements' : 'list upgrades';
  return HELP_ENTRIES.find(entry => entry.keys.includes(key));
}

function history(entries: readonly string[]): CommandResult {
  // El comando en curso ya está en el historial: no se lista a sí mismo (§9.3).
  const previous = entries.length && resolveCommand(entries[entries.length - 1]).command === 'history'
    ? entries.slice(0, -1)
    : entries;
  if (!previous.length) return { messages: ['Sin comandos en el historial.'] };
  return { messages: previous.map((command, index) => `${index + 1}  ${command}`) };
}

// ── Estado ────────────────────────────────────────────────────────────
function formatEffective(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace('.', ',');
}

function formatExact(value: number): string {
  return Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function status(state: GameState, now = Date.now()): CommandResult {
  const act = getCurrentAct(state);
  const progress = Math.floor(getActProgress(state) * 100);
  const maxHealth = getPlayerMaxHealth(state);
  const health = `❤️ Vida: ${state.playerHealth}/${maxHealth}`;
  const campaignComplete = isCampaignComplete(state);
  const actLine = campaignComplete
    ? `🏆 Post-game · Jefes derrotados: ${state.defeatedBosses.length}/${state.bosses.length}`
    : `Acto ${act}: ${actByNumber(act).name} · Progreso al jefe: ${progress}% · Jefes derrotados: ${state.defeatedBosses.length}/${state.bosses.length}`;
  // Fase 3 O7: el estado comparte el objetivo por modo con el HUD. En Jueves,
  // Finde o post-game manda el próximo paso real, no el cierre de campaña.
  const showModeObjective = campaignComplete || isThursdayActive(state) || isFridayActive(state, now);
  const objectiveLine = showModeObjective ? buildObjective(state, now).label : null;
  const effectiveCps = calculateEffectiveCPS(state, now);
  const donating = now < state.donateEndTime;
  const cpsText = donating
    ? `CPS efectivo: ${formatEffective(effectiveCps)} (base ${formatEffective(state.cps)}, Donación ×1,25)`
    : effectiveCps !== state.cps
      ? `CPS efectivo: ${formatEffective(effectiveCps)} (base ${formatEffective(state.cps)})`
      : `CPS: ${formatEffective(state.cps)}`;
  const lines = [
    `Café disponible: ${formatExact(state.coffee)} · Total juntado: ${formatExact(state.totalCoffee)} · ${cpsText}`,
    `Carisma: ${state.charisma} · Fuerza Cafetera: ${state.coffeeStrength}`,
    state.playerHealth < maxHealth && !state.inDungeon
      ? `${health} — te curás al entrar o salir.`
      : health,
    actLine,
    ...(objectiveLine ? [objectiveLine] : []),
    `Logros: ${state.achievements.length}`
  ];
  if (state.currentBoss) {
    lines.push(`⚔️ En combate: ${bossDisplayName(state.currentBoss)} · ${Math.max(0, state.currentBoss.health)}/${state.currentBoss.maxHealth} HP.`);
  } else if (state.currentMonster) {
    lines.push(`⚔️ En combate: ${state.currentMonster.name} · ${Math.max(0, state.currentMonster.health)}/${state.currentMonster.maxHealth} HP.`);
  } else if (dungeonBossDefeated(state)) {
    lines.push('🏆 Jefe derrotado. Salí para continuar.');
  } else {
    lines.push(...describePendingBoss(state));
  }
  if (now < state.donateEndTime) {
    const seconds = Math.ceil((state.donateEndTime - now) / 1000);
    lines.push(`☕ Donación activa: +25% CPS (${seconds}s restantes)`);
  }
  if (state.thursdayModeUnlocked) {
    lines.push(`⏰ Jueves ${getThursdayClock(state)} | Puntos: ${state.buenFindePoints}/${getRequiredFridayPoints(state)} pts | ${formatFridayLevel(state.fridayLevel)}`);
  }
  return { messages: lines };
}

function dungeonBossDefeated(state: GameState): boolean {
  if (!state.inDungeon || !state.currentDungeonKey) return false;
  const boss = state.bosses.find(candidate => candidate.dungeon === state.currentDungeonKey);
  return Boolean(boss && state.defeatedBosses.includes(boss.name));
}

// §5.2: aviso de jefe pendiente con `displayName` y comando copiable.
function describePendingBoss(state: GameState): string[] {
  const pending = getPendingBoss(state);
  if (!pending) return [];
  const dungeon = getDungeonByKey(pending.dungeon);
  if (!dungeon) return [`⚔️ ${bossDisplayName(pending)} te espera en su mazmorra.`];
  if (state.inDungeon) {
    return [
      `⚔️ ${bossDisplayName(pending)} te espera en ${dungeon.displayName}.`,
      state.currentDungeonKey === pending.dungeon
        ? '   Estás dentro: usá "pelear" o acercate al jefe.'
        : '   Estás dentro; al salir, explorá esa mazmorra.'
    ];
  }
  return [
    `⚔️ ${bossDisplayName(pending)} te espera en ${dungeon.displayName}.`,
    `   Escribí: explorar ${getDungeonAlias(dungeon)}`
  ];
}

// ── Compras ───────────────────────────────────────────────────────────
function buy(state: GameState, target: string): CommandResult {
  if (!target) {
    const lines = [
      `🛒 Falta el nombre de la mejora. Tu café: ${formatExact(state.coffee)}.`,
      ...formatGroupedUpgrades(state),
      'Escribí "comprar <mejora>", por ejemplo "comprar maquina".'
    ];
    return { messages: lines };
  }
  const key = findUpgradeKey(state, target);
  if (!key) {
    const suggestion = suggestUpgrade(target);
    const hint = suggestion ? ` ¿Quisiste decir "${suggestion}"?` : '';
    return { messages: [`❓ No existe la mejora "${target}".${hint} Escribí "lista mejoras" para ver el catálogo.`] };
  }
  const result = buyUpgrade(state, key);
  const messages = [...result.messages];
  if (result.ok) {
    messages.push(...checkAchievements(state));
    messages.push(...checkThursdayUnlock(state));
    if (key === 'upgrade1') {
      const next = recommendNextUpgrade(state, state.upgrades[key]?.name ?? '');
      if (next) {
        messages.push(next.message);
        const combat = recommendCombatForBoss(state, next.upgrade);
        if (combat) messages.push(combat);
      }
    }
  }
  return { messages, save: result.ok };
}

// ECO-01: tras la primera máquina, la mejor relación café/punto alcanzable.
function recommendNextUpgrade(state: GameState, boughtName: string): { message: string; upgrade: Upgrade } | undefined {
  const rows = Object.values(state.upgrades)
    .map(upgrade => ({
      upgrade,
      cost: getUpgradeCost(upgrade),
      points: (upgrade.cpsIncrease ?? 0) + (upgrade.charismaIncrease ?? 0) + (upgrade.coffeeStrengthIncrease ?? 0)
    }))
    .filter(row => row.points > 0)
    .filter(row => !isUpgradeLockedByAct(state, row.upgrade));
  if (!rows.length) return undefined;

  const ratio = (row: { cost: number; points: number }): number => row.cost / row.points;
  const affordable = rows.filter(row => state.coffee >= row.cost).sort((left, right) => ratio(left) - ratio(right));
  const pick = affordable[0] ?? [...rows].sort((left, right) => left.cost - right.cost)[0];
  const effects: string[] = [];
  if (pick.upgrade.cpsIncrease) effects.push(`+${pick.upgrade.cpsIncrease} CPS`);
  if (pick.upgrade.charismaIncrease) effects.push(`+${pick.upgrade.charismaIncrease} Carisma`);
  if (pick.upgrade.coffeeStrengthIncrease) effects.push(`+${pick.upgrade.coffeeStrengthIncrease} Fuerza`);
  const name = pick.upgrade.name === boughtName ? `otra ${pick.upgrade.name}` : pick.upgrade.name;
  const missing = Math.max(0, Math.ceil(pick.cost - state.coffee));
  const missingText = missing > 0 ? `Te faltan ${formatExact(missing)}.` : 'Ya te alcanza.';
  const act = getCurrentAct(state);
  const nextGate = state.bosses.find(boss => boss.act === act)?.spawnAt ?? 3000;
  const tail = affordable.length
    ? `Sigue siendo la mejor relación café/punto; el CPS es la vía a ${formatExact(nextGate)}.`
    : `Es la opción más barata para seguir; el CPS es la vía a ${formatExact(nextGate)}.`;
  const cpsText = pick.upgrade.cpsIncrease
    ? ` CPS: ${formatExact(state.cps)} → ${formatExact(state.cps + pick.upgrade.cpsIncrease)}.`
    : '';
  return { message: `💡 Próxima compra: ${name} — ${formatExact(pick.cost)} café (${effects.join(' ')}). ${missingText}${cpsText} ${tail}`, upgrade: pick.upgrade };
}

// Si hay un jefe pendiente, sugerí una mejora de combate alcanzable junto a la de CPS.
function recommendCombatForBoss(state: GameState, excluded?: Upgrade): string | undefined {
  const boss = getPendingBoss(state);
  if (!boss) return undefined;
  const rows = Object.entries(state.upgrades)
    .map(([key, upgrade]) => ({
      key,
      upgrade,
      cost: getUpgradeCost(upgrade),
      points: (upgrade.charismaIncrease ?? 0) + (upgrade.coffeeStrengthIncrease ?? 0)
    }))
    .filter(row => row.upgrade !== excluded && row.points > 0 && !row.upgrade.cpsIncrease && row.key !== 'upgrade1' && state.coffee >= row.cost && !isUpgradeLockedByAct(state, row.upgrade))
    .sort((left, right) => right.points - left.points || left.cost - right.cost);
  const pick = rows[0];
  if (!pick) return undefined;
  const effects: string[] = [];
  if (pick.upgrade.charismaIncrease) effects.push(`+${pick.upgrade.charismaIncrease} Carisma`);
  if (pick.upgrade.coffeeStrengthIncrease) effects.push(`+${pick.upgrade.coffeeStrengthIncrease} Fuerza`);
  return `⚔️ Para ${bossDisplayName(boss)}: ${pick.upgrade.name} (${effects.join(' ')}).`;
}

function list(state: GameState, target: string): CommandResult {
  if (isAchievementsTarget(target)) return listAchievements(state);
  if (isUpgradesTarget(target)) return listUpgrades(state);
  // `list` sin argumento devuelve su propia ayuda (§5.4).
  const upgrades = HELP_ENTRIES.find(entry => entry.keys.includes('list upgrades'));
  const achievements = HELP_ENTRIES.find(entry => entry.keys.includes('list achievements'));
  return { messages: [upgrades?.text ?? '', achievements?.text ?? ''].filter(Boolean) };
}

interface UpgradeRow {
  upgrade: Upgrade;
  cost: number;
  effects: string[];
  ratio: number;
  combat: boolean;
  blocked: boolean;
}

function buildUpgradeRows(state: GameState): UpgradeRow[] {
  return Object.values(state.upgrades).map(upgrade => {
    const points = (upgrade.cpsIncrease ?? 0) + (upgrade.charismaIncrease ?? 0) + (upgrade.coffeeStrengthIncrease ?? 0);
    const effects: string[] = [];
    if (upgrade.cpsIncrease) effects.push(`+${upgrade.cpsIncrease} CPS`);
    if (upgrade.charismaIncrease) effects.push(`+${upgrade.charismaIncrease} Carisma`);
    if (upgrade.coffeeStrengthIncrease) effects.push(`+${upgrade.coffeeStrengthIncrease} Fuerza`);
    const cost = getUpgradeCost(upgrade);
    return {
      upgrade,
      cost,
      effects,
      ratio: points > 0 ? cost / points : Number.POSITIVE_INFINITY,
      combat: Boolean(upgrade.charismaIncrease || upgrade.coffeeStrengthIncrease),
      blocked: isUpgradeLockedByAct(state, upgrade)
    };
  });
}

function findUpgradeKey(state: GameState, target: string): string | undefined {
  if (state.upgrades[target]) return target;
  const normalized = normalizeText(target);
  const alias = Object.entries(UPGRADE_ALIASES).find(([name]) => normalizeText(name) === normalized);
  return alias?.[1];
}

function suggestUpgrade(target: string): string | undefined {
  const keys = Object.keys(UPGRADE_ALIASES)
    .filter(key => key !== 'machine')
    .map(key => normalizeText(key));
  let best: { key: string; distance: number } | null = null;
  for (const key of keys) {
    const distance = levenshtein(target, key);
    if (!best || distance < best.distance) best = { key, distance };
  }
  const maxDistance = Math.max(2, Math.floor(target.length / 2));
  if (best && best.distance <= maxDistance) return best.key;
  const prefix = keys.find(key => key.startsWith(target) || target.startsWith(key));
  return prefix;
}

// Formato de §9.4: nombre visible, efectos, x{n}, costo, café/punto y ★ en la mejor
// relación. El costo se redondea solo al mostrar; el puntaje no lleva juicio automático.
function formatGroupedUpgrades(state: GameState): string[] {
  const rows = buildUpgradeRows(state);
  const best = Math.min(...rows.map(row => row.ratio));
  const line = (row: UpgradeRow): string => {
    const ratio = Number.isFinite(row.ratio)
      ? `${row.ratio.toFixed(1).replace('.', ',')} café/punto`
      : 'sin efecto';
    const star = row.ratio === best ? ' ★' : '';
    const name = `${row.upgrade.name}${row.combat ? ' [combate]' : ''}`;
    return `${name} — ${row.effects.join(' ')} — tenés ${row.upgrade.owned} — ${formatExact(row.cost)} café — ${ratio}${star}`;
  };

  const affordable = rows.filter(row => !row.blocked && state.coffee >= row.cost);
  const next = rows.filter(row => !row.blocked && state.coffee < row.cost);
  const blocked = rows.filter(row => row.blocked);

  const lines = ['Mejoras (★ = mejor café/punto):'];
  if (affordable.length) lines.push('Alcanza ahora:', ...affordable.map(line));
  if (next.length) lines.push('Próxima:', ...next.map(line));
  if (blocked.length) lines.push('Bloqueada por acto:', ...blocked.map(line));
  lines.push('★ = mejor café/punto · café/punto = costo por punto');
  return lines;
}

function listUpgrades(state: GameState): CommandResult {
  return { messages: formatGroupedUpgrades(state) };
}

function listAchievements(state: GameState): CommandResult {
  return { messages: state.achievements.length ? ['Logros:', ...state.achievements.map(a => `- ${a}`)] : ['Ningún logro aún.'] };
}

// ── Jefe ──────────────────────────────────────────────────────────────
function bossRiskLine(state: GameState, bossRef: Boss, health: number): string {
  const damage = Math.max(1, getPlayerDamage(state, true));
  const hits = Math.ceil(health / damage);
  const counter = Math.max(1, BOSS_COUNTER_BASE + BOSS_COUNTER_PER_ACT * bossRef.act);
  const turnsToDie = Math.ceil(state.playerHealth / counter);
  const level = hits <= turnsToDie ? 'bajo' : hits <= turnsToDie + 2 ? 'medio' : 'alto';
  const golpes = hits === 1 ? 'golpe' : 'golpes';
  return `   Riesgo ${level}: el jefe te mata en ~${turnsToDie} y necesitás ~${hits} ${golpes}.`;
}

function boss(state: GameState): CommandResult {
  if (state.currentBoss) {
    const health = `❤️ Vida: ${state.playerHealth}/${getPlayerMaxHealth(state)}`;
    const damage = getPlayerDamage(state, true);
    return {
      messages: [
        `Jefe: ${bossDisplayName(state.currentBoss)} | Vida: ${state.currentBoss.health}/${state.currentBoss.maxHealth} | Daño: ${damage}`,
        health,
        bossRiskLine(state, state.currentBoss, state.currentBoss.health)
      ]
    };
  }
  if (dungeonBossDefeated(state)) return { messages: ['🏆 Jefe derrotado. Salí para continuar.'] };
  if (state.defeatedBosses.length >= state.bosses.length) {
    return { messages: ['🏆 No quedan jefes.', `Próximo objetivo: ${buildObjective(state).label}`] };
  }

  const pending = getPendingBoss(state);
  if (pending) {
    return { messages: [...describePendingBoss(state), bossRiskLine(state, pending, pending.maxHealth)] };
  }

  const act = getCurrentAct(state);
  const next = state.bosses.find(candidate => candidate.act === act && !state.defeatedBosses.includes(candidate.name));
  if (next) {
    const missing = Math.max(0, next.spawnAt - state.totalCoffee);
    const dungeon = getDungeonByKey(next.dungeon);
    const lines = [`👑 Próximo jefe: ${bossDisplayName(next)} — aparece a los ${formatExact(next.spawnAt)} de café total; te faltan ${formatExact(missing)}.`];
    if (dungeon) {
      lines.push(state.inDungeon
        ? `   Estás dentro; al salir, explorá ${dungeon.displayName}.`
        : `   Irá en ${dungeon.displayName}: "explorar ${getDungeonAlias(dungeon)}".`);
    }
    lines.push(bossRiskLine(state, next, next.maxHealth));
    return { messages: lines };
  }
  return { messages: ['No hay jefe activo.'] };
}

function reset(target: string): CommandResult {
  if (target !== 'confirm' && target !== 'confirmar') {
    return { messages: ['⚠️ Esto borra toda la partida y no se puede deshacer. Si estás seguro, escribí "reiniciar confirmar".'] };
  }
  // Un solo mensaje: lo imprime `GameEngineService.reset()`.
  return { messages: [], reset: true };
}

function story(state: GameState, target: string): CommandResult {
  const storyDialogues = DIALOGUES.filter(dialogue => dialogue.narrator !== 'Sistema');
  const maxIndex = Math.min(state.currentDialogueIndex, DIALOGUES.length - 1);
  let unlocked = -1;
  for (let i = 0; i <= maxIndex; i++) {
    if (DIALOGUES[i].narrator !== 'Sistema') unlocked += 1;
  }

  if (!target) {
    const lines = ['=== GUION DESBLOQUEADO ==='];
    for (let i = 0; i <= unlocked; i++) {
      lines.push(`${i + 1}. [Acto ${storyDialogues[i].act}] ${storyDialogues[i].title}`);
    }
    lines.push('Escribí "historia N" para leer un diálogo completo.');
    return { messages: lines };
  }
  if (!/^\d+$/.test(target)) {
    return { messages: [`Número inválido: "${target}". Escribí "historia" para ver la lista.`] };
  }
  const number = parseInt(target, 10);
  const index = number - 1;
  if (number < 1 || index > unlocked) {
    return { messages: [`El diálogo ${number} todavía no está desbloqueado (podés leer del 1 al ${unlocked + 1}).`] };
  }
  const dialogue = storyDialogues[index];
  return {
    messages: [
      `${number}. ${dialogue.title}`,
      `Narrador: ${dialogue.narrator} | Acto ${dialogue.act}`,
      dialogue.message
    ]
  };
}

function map(state: GameState): CommandResult {
  if (!state.inDungeon) {
    return { messages: ['🗺️ No estás en una mazmorra. Escribí "mazmorras" para ver las disponibles.'] };
  }
  return { messages: [renderMap(state)] };
}

function explore(state: GameState, target: string): CommandResult {
  // Sin argumento, dentro de una mazmorra no se sugiere explorar.
  if (!target) {
    if (state.inDungeon && state.currentDungeonKey) {
      const dungeon = getDungeonByKey(state.currentDungeonKey);
      return { messages: [`Estás dentro de ${dungeon?.displayName ?? 'la mazmorra'}. Usá "mapa", "pelear" o "salir".`] };
    }
    return dungeons(state);
  }
  // §5.2: una sola resolución para clave interna, `displayName` y alias (con o sin tildes).
  const key = findDungeonKey(target);
  if (!key) {
    return { messages: [`🗺️ No conozco la mazmorra "${target}". Escribí "mazmorras" para ver las disponibles.`] };
  }
  return merge(enterDungeon(state, key), { save: true });
}

function go(state: GameState, target: string): CommandResult {
  const dir = DIRECTIONS[target];
  if (!dir) return { messages: [BAD_DIRECTION] };
  return merge(movePlayer(state, dir[0], dir[1]), { save: true });
}

function dungeons(state: GameState): CommandResult {
  // §5.2/§5.4: `displayName` + comando copiable + estado; nunca la clave interna.
  // Decisión: una mazmorra abierta cuyo jefe todavía no spawneó se muestra sin estado
  // extra (la mazmorra está disponible); las tres etiquetas de §5.2 cubren el resto.
  const lines = Object.keys(state.dungeonMaps).map(key => {
    const dungeon = getDungeonByKey(key);
    const boss = state.bosses.find(b => b.dungeon === key);
    const displayName = dungeon ? dungeon.displayName : key;
    const command = dungeon ? `explorar ${getDungeonAlias(dungeon)}` : key;
    let statusLine = '';
    if (boss && isBossDefeated(state, boss.name)) {
      statusLine = '✅ completada';
    } else if (!isDungeonUnlocked(state, key)) {
      statusLine = `🔒 acto ${boss ? boss.act : 1}`;
    } else if (boss && isBossAvailable(state, boss)) {
      statusLine = '⚔️ jefe disponible';
    } else if (boss) {
      const missing = Math.max(0, boss.spawnAt - state.totalCoffee);
      statusLine = `👑 jefe a ${formatExact(boss.spawnAt)} (faltan ${formatExact(missing)})`;
    }
    return `- ${displayName} — ${command}${statusLine ? ` — ${statusLine}` : ''}`;
  });
  return { messages: ['Mazmorras:', ...lines] };
}

function fight(state: GameState, ctx: CommandContext): CommandResult {
  if (state.currentBoss) return merge(fightBoss(state, ctx.now), { save: true });
  if (state.currentMonster) return merge(fightMonster(state, ctx.now), { save: true });
  if (state.inDungeon) {
    if (dungeonBossDefeated(state)) return { messages: ['El jefe ya cayó. Escribí "salir" para continuar.'] };
    return merge(fightMonster(state, ctx.now), { save: true });
  }
  return { messages: ['🗺️ No estás en una mazmorra. Entrá con "explorar <mazmorra>".'] };
}

// ── Créditos (design §4.3) ────────────────────────────────────────────
function credits(state: GameState): CommandResult {
  if (state.totalCoffee < 100000 || state.defeatedBosses.length < 6) {
    return { messages: ['Los créditos se desbloquean al derrotar a los 6 jefes y llegar a 100.000 de café total.'] };
  }
  return {
    messages: [
      "🏆 ANCLETO'S COFFEE WORLD",
      'Un juego sobre café, jefes y un jueves que no termina.',
      'Dirección general: Ancleto, el mejor CEO del mundo.',
      'Café: la Máquina Verde, el Sifón Japonés y 19 perros guardianes.',
      'Reparto: Damián (900% de aporte), Arganaraz (renuncia operística), Matías (CEO honorario), Lucía (sonrisa inquebrantable).',
      'Agradecimiento especial: a vos, que escribiste "work" cuatro mil veces.',
      'El café es un viaje sin fin. Nos vemos el jueves.',
      'Seguís en el juego: escribí "estado" o "ayuda" cuando quieras volver.'
    ]
  };
}

// ── Comandos de desarrollo ────────────────────────────────────────────
function runDevCommand(state: GameState, action: string, target: string, ctx: CommandContext): CommandResult | null {
  switch (action) {
    case 'devhelp':
      return { messages: [
        '🔧 setcoffee|settotal|setcps|setcharisma|setstrength [n]',
        '🔧 unlockall | listbosses | spawnboss [n] | defeatboss [n] | resetbosses',
        '🔧 jumpact [1-6] | forcedialogue [i] | nextdialogue',
        '🔧 addachievement [n] | clearachievements | godmode | devinfo',
        '🔧 tickthursday | setpostgame'
      ] };
    case 'devinfo': {
      const dungeon = state.currentDungeonKey ? getDungeonByKey(state.currentDungeonKey) : undefined;
      return { messages: [
        `🔧 Dev: ON | Dungeon: ${dungeon ? dungeon.displayName : 'ninguna'} | Jefe: ${state.currentBoss?.name ?? 'ninguno'}`,
        `🔧 Jefes: ${state.defeatedBosses.length}/${state.bosses.length} | Acto: ${getCurrentAct(state)} | Logros: ${state.achievements.length}`
      ] };
    }
    case 'setcoffee': state.coffee = parseInt(target, 10) || 0; return { messages: [`🔧 Café = ${state.coffee}`], save: true };
    case 'settotal': state.totalCoffee = parseInt(target, 10) || 0; return { messages: [`🔧 Total = ${state.totalCoffee}`], save: true };
    case 'setcps': state.cps = parseInt(target, 10) || 0; return { messages: [`🔧 CPS = ${state.cps}`], save: true };
    case 'setcharisma': state.charisma = parseInt(target, 10) || 0; return { messages: [`🔧 Carisma = ${state.charisma}`], save: true };
    case 'setstrength': state.coffeeStrength = parseInt(target, 10) || 0; return { messages: [`🔧 Fuerza = ${state.coffeeStrength}`], save: true };
    case 'unlockall': {
      // Desbloqueo real (§5.4): los 5 primeros jefes caen y el Acto 6 queda abierto con
      // Lucía disponible, así todas las mazmorras y las compras quedan accesibles.
      const lastBoss = state.bosses[state.bosses.length - 1];
      state.defeatedBosses = state.bosses
        .filter(boss => boss.name !== lastBoss.name)
        .map(boss => boss.name);
      state.totalCoffee = Math.max(state.totalCoffee, lastBoss.spawnAt);
      const messages = [
        `🔧 Todo desbloqueado: ${state.defeatedBosses.length} jefes derrotados, Acto ${getCurrentAct(state)} y ${Object.keys(state.dungeonMaps).length} mazmorras abiertas.`
      ];
      messages.push(...checkAchievements(state));
      return { messages, save: true };
    }
    case 'godmode':
      state.coffee = 999999; state.totalCoffee = 999999; state.cps = 9999; state.charisma = 999; state.coffeeStrength = 999;
      return { messages: ['🔧 MODO DIOS: recursos al máximo.'], save: true };
    case 'listbosses':
      return { messages: ['🔧 Jefes:', ...state.bosses.map(b => `🔧 ${bossDisplayName(b)} ${state.defeatedBosses.includes(b.name) ? '✅' : '❌'} acto ${b.act}`)] };
    case 'spawnboss': {
      const boss = state.bosses.find(b => normalizeText(b.name).includes(target));
      if (!boss) return { messages: ['🔧 Jefe no encontrado.'] };
      state.currentBoss = { ...boss, health: boss.maxHealth };
      state.inDungeon = true;
      state.currentDungeonKey = boss.dungeon;
      const dungeon = getDungeonByKey(boss.dungeon);
      return { messages: [`🔧 ${bossDisplayName(boss)} spawneado en ${dungeon ? dungeon.displayName : boss.dungeon}.`], save: true };
    }
    case 'defeatboss': {
      const boss = state.bosses.find(b => normalizeText(b.name).includes(target));
      if (!boss) return { messages: ['🔧 Jefe no encontrado.'] };
      if (!state.defeatedBosses.includes(boss.name)) {
        state.defeatedBosses.push(boss.name);
        state.coffee += boss.reward;
        state.totalCoffee += boss.reward;
      }
      return { messages: [`🔧 ${bossDisplayName(boss)} derrotado.`], save: true };
    }
    case 'resetbosses':
      state.defeatedBosses = [];
      state.currentBoss = null;
      return { messages: ['🔧 Jefes reseteados.'], save: true };
    case 'jumpact': {
      const act = parseInt(target, 10);
      if (act < 1 || act > 6) return { messages: ['🔧 Acto inválido (1-6).'] };
      state.defeatedBosses = state.bosses.filter(b => b.act < act).map(b => b.name);
      state.totalCoffee = Math.max(state.totalCoffee, actByNumber(act).start);
      return { messages: [`🔧 Saltaste al Acto ${act}.`], save: true };
    }
    case 'forcedialogue': {
      const i = parseInt(target, 10);
      if (i < 0 || i >= DIALOGUES.length) return { messages: ['🔧 Índice inválido.'] };
      state.currentDialogueIndex = i;
      state.totalCoffee = Math.max(state.totalCoffee, DIALOGUES[i].threshold);
      return { messages: [`🔧 Diálogo: "${DIALOGUES[i].title}".`], save: true };
    }
    case 'nextdialogue':
      state.currentDialogueIndex = Math.min(DIALOGUES.length - 1, state.currentDialogueIndex + 1);
      return { messages: [`🔧 Diálogo ${state.currentDialogueIndex}.`], save: true };
    case 'addachievement':
      if (target && !state.achievements.includes(target)) state.achievements.push(target);
      return { messages: ['🔧 Logro agregado.'], save: true };
    case 'clearachievements':
      state.achievements = [];
      return { messages: ['🔧 Logros limpiados.'], save: true };
    case 'tickthursday':
      return { messages: tickThursday(state, ctx.random), save: true };
    case 'setpostgame':
      // Deja el post-game listo para probar el roguelike sin jugar los 5 jueves.
      state.postGameCompleted = true;
      state.thursdayModeUnlocked = true;
      state.fridayLevel = Math.max(state.fridayLevel, POST_GAME_COMPLETION_FRIDAY_LEVEL);
      return { messages: ['🔧 Post-game activado: "rogue" ya inicia una partida.'], save: true };
    default:
      return null;
  }
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const matrix: number[][] = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(matrix[i - 1][j] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j - 1] + cost);
    }
  }
  return matrix[a.length][b.length];
}

interface CommandSuggestion {
  canonical: string;
  display: string;
}

function suggestCommand(input: string): CommandSuggestion | undefined {
  const normalized = normalizeText(input);
  let best: { key: string; distance: number } | null = null;
  for (const name of COMMAND_NAMES) {
    const distance = levenshtein(normalized, name);
    if (!best || distance < best.distance) best = { key: name, distance };
  }
  const maxDistance = normalized.length <= 3 ? 1 : 2;
  if (best && best.distance <= maxDistance) return suggestionFor(best.key);
  const prefix = COMMAND_NAMES.find(name => name.startsWith(normalized) || normalized.startsWith(name));
  return prefix ? suggestionFor(prefix) : undefined;
}

// Muestra el label ES aunque se haya tipeado un alias EN (wrok → trabajar (work)).
function suggestionFor(name: string): CommandSuggestion {
  const canonical = COMMAND_ALIASES[name] ?? name;
  const entry = HELP_ENTRIES.find(candidate => candidate.keys.includes(canonical));
  const label = entry?.label;
  return {
    canonical,
    display: label && label !== canonical ? `${label} (${canonical})` : canonical
  };
}

export function describeAvailableUpgrades(): string[] {
  return Object.keys(INITIAL_UPGRADES);
}
