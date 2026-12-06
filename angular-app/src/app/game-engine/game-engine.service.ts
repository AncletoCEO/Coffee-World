import { Injectable, OnDestroy, signal } from '@angular/core';
import {
  GameState,
  applyOfflineProgress,
  applySuspendedCredit,
  checkAchievements,
  checkCpsMilestones,
  checkThursdayUnlock,
  createInitialState,
  deserializeState,
  getCurrentAct,
  getLatestDialogueIndex,
  getPendingBoss,
  produceCoffee,
  serializeState,
  tickThursday,
  endFriday
} from './game-engine';
import { actByNumber, bossDisplayName, DIALOGUES, getDungeonAlias, getDungeonByKey } from './content';
import { runCommand, describeLoadedGame } from './commands';
import { GameStateService } from '../game-state.service';
import { SaveLoadService } from '../save-load.service';

type LoadStatus = 'none' | 'loaded' | 'corrupt';
type SaveSlot = 'auto' | 'checkpoint';
type LoadMode = 'newest' | SaveSlot | 'checkpoint-or-auto';

@Injectable({
  providedIn: 'root'
})
export class GameEngineService implements OnDestroy {
  public readonly log = signal<string[]>([]);
  public readonly devMode = signal(false);
  public readonly milestone = signal<string | null>(null);
  // A1: la hidratación ocurre antes de que la terminal se suscriba. Este par de
  // señales permite anunciar una sola vez lo que ya estaba en el log inicial.
  public readonly announcement = signal<{ id: number; text: string } | null>(null);
  public readonly initialAnnouncement = signal<string[]>([]);
  private announcementCounter = 0;

  private interval: ReturnType<typeof setInterval> | null = null;
  private ticksSinceSave = 0;
  // O1: último instante cuyo tiempo de juego ya se acreditó (base del catch-up).
  private lastTickAt: number | null = null;
  private lastAct = 1;
  private lastBossName: string | null = null;
  private lifecycleAttached = false;
  private lastSaveSucceeded = true;
  private pendingLoadMessages: string[] = [];
  private lastLoadSource: 'auto' | 'checkpoint' | null = null;
  private lastLoadedSavedAt = 0;
  private static readonly SAVE_EVERY_TICKS = 15;
  // O27: el scrollback puede ser enorme; el DOM ya recorta, acá topamos el arreglo.
  private static readonly MAX_LOG_LINES = 5000;
  // O10: lock por pestaña con heartbeat implícito en cada tick (TTL 6 s).
  private static readonly TAB_LOCK_KEY = 'coffee-world-tab-lock';
  private static readonly TAB_LOCK_TTL_MS = 6000;
  private readonly tabId = `tab-${Math.random().toString(36).slice(2)}-${Date.now()}`;
  private isLockOwner = true;
  private lockWarningShown = false;
  // O10 takeover: esta pestaña perdió el lock y debe recargar el save más
  // nuevo antes de volver a escribir. Nunca autoguarda estado viejo.
  private staleFollower = false;
  private takeoverHappened = false;

  private readonly onBeforeUnload = (): void => {
    this.saveState();
    this.releaseTabLock();
  };

  // O4 + O10: al pasar a segundo plano se guarda y se libera el lock. La
  // pestaña queda como follower: al volver debe recargar el save más nuevo.
  private goToBackground(): void {
    this.saveState();
    this.releaseTabLock();
    this.staleFollower = true;
  }

  // O4: además de beforeunload, `pagehide` cubre cierres anormales en mobile.
  private readonly onPageHide = (): void => {
    this.goToBackground();
  };

  // O4 + O1: al ocultar se guarda; al volver se recarga y se acredita el tiempo.
  private readonly onVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden') {
      this.goToBackground();
    } else {
      this.catchUpSuspended();
    }
  };

  // O10: otra pestaña tomó el lock; esta deja de autoguardar.
  private readonly onStorage = (event: StorageEvent): void => {
    if (event.key !== GameEngineService.TAB_LOCK_KEY) return;
    if (!event.newValue) {
      this.lockWarningShown = false;
      return;
    }
    try {
      const record = JSON.parse(event.newValue) as { id?: string };
      if (record?.id && record.id !== this.tabId) {
        this.isLockOwner = false;
        // Bloqueante O10: aunque el lock se libere, esta pestaña no puede
        // retomar y guardar estado viejo sin recargar primero.
        this.staleFollower = true;
        this.warnOtherTab();
      }
    } catch {
      // Registro ilegible: el próximo tick lo reemplaza si está vencido.
    }
  };

  constructor(
    private readonly saveLoadService: SaveLoadService,
    private readonly gameStateService: GameStateService
  ) {
    const loadStatus = this.loadState('newest', false);
    const coffeeBefore = this.state.coffee;
    const cpsBefore = this.state.cps;
    this.lastTickAt = Date.now();
    this.ensureTabLock(this.lastTickAt);
    const milestoneMessages = checkCpsMilestones(this.state);
    if (milestoneMessages.length) {
      // Emití el CPS con hitos aunque no haya offline, y antes del catch-up.
      this.gameStateService.setState({ ...this.state });
      this.milestone.set(milestoneMessages[milestoneMessages.length - 1]);
      this.pushLog(milestoneMessages);
    }
    const offlineMessages = this.catchUpOffline();
    const coffeeGain = Math.max(0, Math.round(this.state.coffee - coffeeBefore));
    const cpsGain = Math.max(0, Math.round(this.state.cps - cpsBefore));
    const loadWarnings = this.pendingLoadMessages;
    if (loadWarnings.length) {
      this.pushLog(loadWarnings);
      this.pendingLoadMessages = [];
    }
    this.syncNarrationTrackers();
    if (loadStatus === 'loaded') {
      this.narrateLoadedGame();
    } else {
      this.narrateOpening();
    }
    // A1: el anuncio inicial es breve; el detalle técnico (CPS offline, café,
    // acto) queda solo en el scrollback visual. Los avisos de save dañado sí
    // se anuncian porque requieren acción del jugador.
    const initialAnnouncement: string[] = [];
    if (loadWarnings.length) initialAnnouncement.push(...loadWarnings);
    if (offlineMessages.length && coffeeGain > 0) {
      initialAnnouncement.push(`💾 Volviste: +${formatAnnouncementNumber(coffeeGain)} café.`);
    }
    if (milestoneMessages.length && cpsGain > 0) {
      initialAnnouncement.push(`🎁 Hitos iniciales: +${cpsGain} CPS.`);
    }
    if (loadStatus === 'loaded') initialAnnouncement.push('💾 Partida recargada.');
    this.initialAnnouncement.set(initialAnnouncement);
  }

  get state(): GameState {
    return this.gameStateService.state();
  }

  // A1: entrega el anuncio inicial una sola vez; un remount no lo repite.
  consumeInitialAnnouncement(): string[] {
    const lines = this.initialAnnouncement();
    if (lines.length) this.initialAnnouncement.set([]);
    return lines;
  }

  ngOnDestroy(): void {
    this.stop();
  }

  start(): void {
    if (this.interval !== null) return;
    this.ensureTabLock(Date.now());
    this.interval = setInterval(() => this.tick(), 1000);
    this.attachLifecycle();
  }

  stop(): void {
    if (this.interval !== null) {
      clearInterval(this.interval);
      this.interval = null;
    }
    this.detachLifecycle();
    this.releaseTabLock();
  }

  pushLog(lines: string[], options: { announce?: boolean } = {}): void {
    if (!lines.length) return;
    this.log.update(current => {
      const next = [...current, ...lines];
      return next.length > GameEngineService.MAX_LOG_LINES
        ? next.slice(next.length - GameEngineService.MAX_LOG_LINES)
        : next;
    });
    if (options.announce !== false) this.announce(lines);
  }

  // A1/M1/M2: un único punto decide qué se anuncia. Filtra el eco `>` del
  // comando y entrega un id nuevo en cada lote para forzar el reanuncio aunque
  // el texto se repita (p. ej. dos `limpiar` seguidos).
  private announce(lines: readonly string[]): void {
    const text = lines
      .filter(line => !line.startsWith('>'))
      .join('\n')
      .trim();
    if (!text) return;
    this.announcementCounter += 1;
    this.announcement.set({ id: this.announcementCounter, text });
  }

  // `history` lo pasa la terminal para `history`/`historial` (§9.3).
  execute(input: string, history: readonly string[] = []): string[] {
    const result = runCommand(this.state, input, {
      devMode: this.devMode(),
      now: Date.now(),
      random: Math.random,
      hasSave: () => this.saveLoadService.hasAny(),
      importState: (raw: string) => this.importState(raw),
      history
    });

    if (result.devMode) this.devMode.set(true);
    let loadStatus: LoadStatus | null = null;
    if (result.reset) {
      this.reset();
    } else {
      if (result.load) loadStatus = this.loadState(result.loadSlot ?? 'checkpoint-or-auto', true);
      if (result.checkpoint) {
        this.lastSaveSucceeded = this.saveCheckpoint();
      } else if (result.save) {
        this.lastSaveSucceeded = this.saveState();
      }
    }
    // Reflejá el estado en las señales de inmediato (no esperar al tick de 1 s).
    this.gameStateService.setState({ ...this.state });

    let messages = result.messages;
    if (result.load) {
      if (loadStatus === 'loaded') {
        // El banner se arma después de cargar, para mostrar el save y no el estado previo.
        messages = [...messages, ...this.pendingLoadMessages, ...describeLoadedGame(this.state, this.lastLoadSource ?? 'auto')];
      } else if (loadStatus === 'corrupt') {
        messages = [...this.pendingLoadMessages];
      } else {
        messages = [...messages, '💾 Todavía no hay ningún guardado.'];
      }
      this.pendingLoadMessages = [];
    }
    if (result.checkpoint && !this.lastSaveSucceeded) {
      messages = ['⚠️ No se guardó el checkpoint: otra pestaña está jugando y tiene el guardado. Cerrá la otra pestaña; si querés guardar desde acá, recargá esta.'];
    }
    if (result.clearLog) {
      // M2: `limpiar` vacía el scrollback pero deja una confirmación visible y
      // anunciada; si no, el jugador no tiene evidencia de que funcionó.
      this.log.set([]);
      this.pushLog(messages);
    } else if (!result.reset) {
      this.pushLog(messages);
    }
    return messages;
  }

  tick(now = Date.now()): void {
    const messages: string[] = [];

    this.ensureTabLock(now);
    // El takeover del lock puede haber recargado el estado: tomalo después.
    const state = this.state;
    // O1/QA: si el reloj saltó, acreditá TODO el tiempo ausente con precisión
    // de milisegundos; los gaps de 1–2,5 s ya no se descartan ni sub-acreditan.
    if (this.lastTickAt !== null) {
      const elapsed = now - this.lastTickAt;
      if (elapsed > 1000) {
        const recovered = applySuspendedCredit(state, elapsed - 1000, now);
        if (recovered.length) messages.push(...recovered);
      }
    }
    this.lastTickAt = now;

    produceCoffee(state, now);
    const milestones = checkCpsMilestones(state);
    if (milestones.length) {
      this.milestone.set(milestones[milestones.length - 1]);
      messages.push(...milestones);
    }

    if (state.thursdayModeUnlocked) {
      messages.push(...tickThursday(state));
    }
    if (state.fridayUnlocked && state.fridayEndTime > 0 && now >= state.fridayEndTime) {
      messages.push(...endFriday(state));
    }

    messages.push(...checkAchievements(state));
    messages.push(...checkThursdayUnlock(state));

    const previousDialogue = state.currentDialogueIndex;
    const latestDialogue = getLatestDialogueIndex(state);
    state.currentDialogueIndex = latestDialogue;
    // Anunciar todos los diálogos nuevos: si se cruzan dos umbrales en un
    // tick, no se saltea el intermedio.
    for (let index = previousDialogue + 1; index <= latestDialogue; index++) {
      const dialogue = DIALOGUES[index];
      messages.push(`📧 Nueva historia: "${dialogue.title}" (${dialogue.narrator}).`);
      // El guion completo, tal cual lo escribió el narrador.
      messages.push(...dialogue.message.split('\n'));
    }

    const act = getCurrentAct(state);
    if (act > this.lastAct) {
      messages.push(`🎬 Acto ${act}: ${actByNumber(act).name}`);
      this.lastAct = act;
    }

    const pendingBoss = getPendingBoss(state);
    if (pendingBoss && pendingBoss.name !== this.lastBossName) {
      // §5.2: aviso con `displayName` y comando copiable, nunca la clave interna.
      const dungeon = getDungeonByKey(pendingBoss.dungeon);
      messages.push(`⚔️ ${bossDisplayName(pendingBoss)} te espera en ${dungeon ? dungeon.displayName : 'su mazmorra'}.`);
      if (dungeon) messages.push(`   Escribí: explorar ${getDungeonAlias(dungeon)}`);
      messages.push('   Tip: subí Carisma/Fuerza para pelear (suben tu daño y vida).');
      this.lastBossName = pendingBoss.name;
    }

    this.gameStateService.setState({ ...state });
    if (messages.length) this.pushLog(messages);

    this.ticksSinceSave += 1;
    if (this.ticksSinceSave >= GameEngineService.SAVE_EVERY_TICKS) {
      this.ticksSinceSave = 0;
      this.saveState(now);
    }
  }

  private syncNarrationTrackers(): void {
    this.lastAct = getCurrentAct(this.state);
    // Un save cargado con jefe pendiente vuelve a anunciarlo (y su tip) al primer tick.
    this.lastBossName = this.state.currentBoss?.name ?? null;
  }

  // §9.2: al arrancar se acredita la producción del tiempo ausente (tope 8 h).
  private catchUpOffline(): string[] {
    const messages = applyOfflineProgress(this.state, Date.now());
    if (!messages.length) return [];
    this.gameStateService.setState({ ...this.state });
    this.pushLog(messages);
    this.saveState();
    return messages;
  }

  // O1 + O10: al volver a la pestaña se recarga el save más nuevo (takeover)
  // y recién después se acredita el tiempo que estuvo oculta. Nunca escribe
  // sobre el estado viejo.
  private catchUpSuspended(now = Date.now()): void {
    this.takeoverHappened = false;
    if (!this.ensureTabLock(now)) return;
    const state = this.state;
    let absentMs = 0;
    if (this.takeoverHappened) {
      // El takeover recargó el save más nuevo: el hueco es desde su `lastSeen`,
      // no desde nuestro reloj viejo (evita doble crédito si hubo otra pestaña).
      const lastSave = state.lastSeen ?? 0;
      absentMs = lastSave > 0 ? Math.max(0, now - lastSave) : 0;
    } else if (this.lastTickAt !== null && now - this.lastTickAt > 1000) {
      absentMs = now - this.lastTickAt - 1000;
    }
    this.lastTickAt = now;
    if (absentMs <= 0) return;
    const coffeeBefore = this.state.coffee;
    const messages = applySuspendedCredit(state, absentMs, now);
    if (!messages.length) return;
    const coffeeGain = Math.max(0, Math.round(this.state.coffee - coffeeBefore));
    this.gameStateService.setState({ ...this.state });
    // A1: el bloque técnico queda solo en el scrollback; se anuncia un resumen
    // breve. Si además hubo takeover, su aviso de recarga ya se anunció.
    this.pushLog(messages, { announce: false });
    this.saveState(now);
    const fragments: string[] = [];
    if (coffeeGain > 0) {
      fragments.push(`💾 Volviste: +${formatAnnouncementNumber(coffeeGain)} café.`);
    }
    if (!this.takeoverHappened) fragments.push('💾 Partida recargada.');
    if (fragments.length) this.announce(fragments);
  }

  // §4.6: apertura de partida nueva con la primera línea accionable y el objetivo.
  private narrateOpening(): void {
    this.pushLog([
      "Bienvenido a Ancleto's Coffee World.",
      'Sos el nuevo barista del imperio y el café no se hace solo.',
      'Para arrancar, escribí "work" y ganá 20 café.',
      'Con 10 café comprás la Máquina Verde: escribí "buy machine" y el café se junta solo.',
      'Escribí "help" (o "ayuda") cuando quieras ver todos los comandos.'
    ]);
  }

  // §4.6: partida existente, sin repetir "Bienvenido…" ni el objetivo inicial.
  private narrateLoadedGame(): void {
    this.pushLog(describeLoadedGame(this.state, this.lastLoadSource ?? 'auto'));
  }

  reset(): void {
    this.stop();
    this.saveLoadService.clear();
    this.gameStateService.reset();
    this.devMode.set(false);
    this.lastAct = 1;
    this.lastBossName = null;
    this.lastTickAt = Date.now();
    this.ticksSinceSave = 0;
    // Un solo mensaje de reset (§5.4) y la apertura de partida nueva.
    this.pushLog(['🧹 Juego reiniciado.']);
    this.narrateOpening();
    this.start();
  }

  exportState(): string {
    return serializeState(this.state);
  }

  importState(json: string): boolean {
    let imported: GameState;
    try {
      imported = deserializeState(json);
    } catch {
      return false;
    }
    const previous = this.state;
    const previousTickAt = this.lastTickAt;
    this.gameStateService.setState(imported);
    this.lastTickAt = Date.now();
    // Reflejá la persistencia real: si el lock es de otra pestaña, el import
    // falla y no se deja un checkpoint de la partida anterior.
    const saved = this.saveState();
    if (!saved) {
      this.gameStateService.setState(previous);
      this.lastTickAt = previousTickAt;
      return false;
    }
    // El checkpoint se alinea con el save importado para que `cargar` no vuelva
    // a una partida vieja.
    this.saveCheckpoint();
    return true;
  }

  private attachLifecycle(): void {
    if (this.lifecycleAttached || typeof window === 'undefined') return;
    window.addEventListener('beforeunload', this.onBeforeUnload);
    window.addEventListener('pagehide', this.onPageHide);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    window.addEventListener('storage', this.onStorage);
    this.lifecycleAttached = true;
  }

  private detachLifecycle(): void {
    if (!this.lifecycleAttached || typeof window === 'undefined') return;
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    window.removeEventListener('pagehide', this.onPageHide);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    window.removeEventListener('storage', this.onStorage);
    this.lifecycleAttached = false;
  }

  private saveState(now = Date.now()): boolean {
    return this.writeSlot('auto', now);
  }

  // O9: `guardar` escribe un checkpoint dedicado, separado del autosave.
  private saveCheckpoint(now = Date.now()): boolean {
    return this.writeSlot('checkpoint', now);
  }

  private writeSlot(slot: 'auto' | 'checkpoint', now: number): boolean {
    if (!this.ensureTabLock(now)) return false;
    // O1: `lastSeen` refleja hasta cuándo se acreditó producción, no el momento
    // en que se escribe el archivo; así un salto/suspensión no se pierde.
    const accounted = this.lastTickAt !== null && this.lastTickAt > 0 ? this.lastTickAt : now;
    this.state.lastSeen = Math.max(1, Math.min(now, accounted));
    try {
      const serialized = serializeState(this.state);
      if (slot === 'checkpoint') {
        this.saveLoadService.saveCheckpoint(serialized);
      } else {
        this.saveLoadService.save(serialized);
      }
      return true;
    } catch {
      return false;
    }
  }

  private loadState(mode: LoadMode = 'newest', explicit = false): LoadStatus {
    this.pendingLoadMessages = [];
    this.lastLoadSource = null;
    this.lastLoadedSavedAt = 0;
    const auto = this.saveLoadService.load();
    const checkpoint = this.saveLoadService.loadCheckpoint();
    const candidates: Array<{ slot: SaveSlot; raw: string | null }> = [
      { slot: 'auto', raw: auto },
      { slot: 'checkpoint', raw: checkpoint }
    ];
    const valid: Array<{ slot: SaveSlot; state: GameState; savedAt: number }> = [];
    const corrupt: Array<{ slot: SaveSlot; raw: string }> = [];
    for (const candidate of candidates) {
      if (candidate.raw === null) continue;
      try {
        const parsed = deserializeState(candidate.raw);
        const savedAt = typeof parsed.lastSeen === 'number' && Number.isFinite(parsed.lastSeen) && parsed.lastSeen > 0
          ? parsed.lastSeen
          : 0;
        valid.push({ slot: candidate.slot, state: parsed, savedAt });
      } catch {
        corrupt.push({ slot: candidate.slot, raw: candidate.raw });
      }
    }

    if (valid.length) {
      // O9 final: `cargar` sin slot usa el checkpoint si existe y, si no, el
      // autosave. `cargar auto/checkpoint` fuerzan el slot pedido. El arranque
      // y el takeover usan `newest` para no hacer rollback al abrir la app.
      const bySlot = (slot: SaveSlot) => valid.find(candidate => candidate.slot === slot);
      const newest = () => {
        let pick = valid[0];
        for (const candidate of valid.slice(1)) {
          if (candidate.savedAt > pick.savedAt) pick = candidate;
          else if (candidate.savedAt === pick.savedAt && candidate.slot === 'auto') pick = candidate;
        }
        return pick;
      };
      let chosen: (typeof valid)[number] | undefined;
      if (mode === 'newest') {
        chosen = newest();
      } else if (mode === 'checkpoint-or-auto') {
        chosen = bySlot('checkpoint') ?? bySlot('auto');
      } else {
        chosen = bySlot(mode);
        if (!chosen) {
          this.pendingLoadMessages.push(
            `⚠️ No encontré un ${mode === 'checkpoint' ? 'checkpoint' : 'autoguardado'} válido; cargué el guardado más reciente.`
          );
          chosen = newest();
        }
      }
      if (!chosen) chosen = newest();
      this.gameStateService.setState(chosen.state);
      // Una carga explícita no debe volver a cobrar offline si la pestaña se
      // recarga antes del próximo autosave.
      if (explicit) this.state.lastSeen = Date.now();
      this.lastTickAt = Date.now();
      this.lastLoadSource = chosen.slot;
      this.lastLoadedSavedAt = chosen.savedAt;
      if (corrupt.length) {
        this.reportCorrupt(corrupt, chosen.slot);
        // El slot dañado se limpia: si no, el próximo arranque volvería a
        // respaldarlo. Queda solo el backup rotado.
        for (const bad of corrupt) {
          if (bad.slot === 'auto') this.saveLoadService.clearAuto();
          else this.saveLoadService.clearCheckpoint();
        }
      }
      return 'loaded';
    }

    if (corrupt.length) {
      this.reportCorrupt(corrupt, null);
      this.saveLoadService.clear();
      this.gameStateService.setState(createInitialState());
      this.lastTickAt = Date.now();
      return 'corrupt';
    }
    return 'none';
  }

  // O3: conserva el raw dañado. El mensaje al jugador no expone claves internas;
  // la ruta exacta queda solo en consola para desarrollo.
  private reportCorrupt(bad: Array<{ slot: SaveSlot; raw: string }>, recoveredSlot: SaveSlot | null): void {
    const slotName = (slot: SaveSlot): string => (slot === 'checkpoint' ? 'checkpoint' : 'autoguardado');
    const keys: string[] = [];
    for (const entry of bad) {
      try {
        keys.push(this.saveLoadService.saveCorrupt(entry.raw));
      } catch {
        // Sin copia disponible: el aviso igual explica qué pasó.
      }
    }
    if (keys.length) {
      console.warn(`[CoffeeWorld] Save dañado (${bad.map(entry => slotName(entry.slot)).join(', ')}). Copia: ${keys.join(', ')}`);
    }
    if (recoveredSlot) {
      const corruptes = bad.map(entry => slotName(entry.slot)).join(' y ');
      this.pendingLoadMessages.push(
        `⚠️ El ${corruptes} estaba dañado y se recuperó el ${slotName(recoveredSlot)} sano.`
      );
    } else {
      this.pendingLoadMessages.push(
        '⚠️ El guardado estaba dañado y no se pudo cargar. Guardamos una copia de seguridad y empezamos una partida nueva.'
      );
    }
  }

  // O10: lock entre pestañas. La pestaña dueña refresca el heartbeat en cada
  // tick/save; la que no lo tiene no autoguarda para no pisar la partida.
  private ensureTabLock(now: number): boolean {
    if (typeof localStorage === 'undefined') {
      this.isLockOwner = true;
      return true;
    }
    let record: { id?: string; ts?: number } | null = null;
    try {
      const raw = localStorage.getItem(GameEngineService.TAB_LOCK_KEY);
      record = raw ? JSON.parse(raw) : null;
    } catch {
      record = null;
    }
    const active = Boolean(
      record &&
      typeof record.id === 'string' &&
      typeof record.ts === 'number' &&
      Number.isFinite(record.ts) &&
      now - record.ts < GameEngineService.TAB_LOCK_TTL_MS
    );
    if (active && record!.id !== this.tabId) {
      this.isLockOwner = false;
      this.staleFollower = true;
      this.warnOtherTab();
      return false;
    }
    if (!active && (this.staleFollower || !this.isLockOwner)) {
      // El dueño cerró/ocultó la pestaña: antes de tomar el lock hay que
      // recargar el save más reciente para no pisar su progreso con estado viejo.
      if (!this.takeOverLock()) {
        this.isLockOwner = false;
        return false;
      }
    }
    try {
      localStorage.setItem(GameEngineService.TAB_LOCK_KEY, JSON.stringify({ id: this.tabId, ts: now }));
    } catch {
      // Sin storage disponible igual se juega, pero no hay lock que cuidar.
    }
    this.isLockOwner = true;
    this.staleFollower = false;
    this.lockWarningShown = false;
    return true;
  }

  // Recarga el autosave más nuevo (o el checkpoint si el autosave no sirve)
  // antes de permitir que esta pestaña vuelva a escribir.
  private takeOverLock(): boolean {
    const previousSavedAt = this.state.lastSeen ?? 0;
    const status = this.loadState('newest', false);
    const loadedSavedAt = this.lastLoadedSavedAt;
    this.takeoverHappened = true;
    if (this.pendingLoadMessages.length) {
      this.pushLog(this.pendingLoadMessages);
      this.pendingLoadMessages = [];
    }
    if (status !== 'loaded' && status !== 'none') {
      this.pushLog(['⚠️ No pude retomar el guardado porque la partida está dañada. Recargá esta pestaña para empezar de cero.']);
      return false;
    }
    this.syncNarrationTrackers();
    // Solo se avisa cuando de verdad se recargó un guardado más nuevo; volver
    // del background con el mismo save no debe ensuciar el log.
    if (status === 'loaded' && loadedSavedAt > previousSavedAt) {
      this.pushLog(['🔄 Recargué el último guardado para continuar sin pisar progreso.']);
    }
    return true;
  }

  private releaseTabLock(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(GameEngineService.TAB_LOCK_KEY);
      if (!raw) return;
      const record = JSON.parse(raw) as { id?: string };
      if (record?.id === this.tabId) {
        localStorage.removeItem(GameEngineService.TAB_LOCK_KEY);
      }
    } catch {
      // Registro ilegible: lo reemplazará la próxima pestaña al vencer.
    }
  }

  private warnOtherTab(): void {
    if (this.lockWarningShown) return;
    this.lockWarningShown = true;
    this.pushLog([
      '⚠️ Otra pestaña de Coffee World está jugando y tiene el guardado. Esta pestaña no va a autoguardar para no pisar la partida. Cerrá la otra pestaña; si querés seguir guardando desde acá, recargá esta.'
    ]);
  }
}

// Separador de miles estable, sin depender del locale del navegador.
function formatAnnouncementNumber(value: number): string {
  return Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
