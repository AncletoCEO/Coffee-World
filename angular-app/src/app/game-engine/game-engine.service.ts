import { Injectable, OnDestroy, signal } from '@angular/core';
import {
  GameState,
  applyOfflineProgress,
  applySuspendedCatchUp,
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
import { runCommand, CommandResult, describeLoadedGame } from './commands';
import { GameStateService } from '../game-state.service';
import { SaveLoadService } from '../save-load.service';

type LoadStatus = 'none' | 'loaded' | 'corrupt';

@Injectable({
  providedIn: 'root'
})
export class GameEngineService implements OnDestroy {
  public readonly log = signal<string[]>([]);
  public readonly devMode = signal(false);
  public readonly milestone = signal<string | null>(null);

  private interval: ReturnType<typeof setInterval> | null = null;
  private ticksSinceSave = 0;
  // O1: último instante cuyo tiempo de juego ya se acreditó (base del catch-up).
  private lastTickAt: number | null = null;
  private lastAct = 1;
  private lastBossName: string | null = null;
  private lifecycleAttached = false;
  private lastSaveSucceeded = true;
  private pendingLoadMessages: string[] = [];
  private static readonly SAVE_EVERY_TICKS = 15;
  // O27: el scrollback puede ser enorme; el DOM ya recorta, acá topamos el arreglo.
  private static readonly MAX_LOG_LINES = 5000;
  // O10: lock por pestaña con heartbeat implícito en cada tick (TTL 6 s).
  private static readonly TAB_LOCK_KEY = 'coffee-world-tab-lock';
  private static readonly TAB_LOCK_TTL_MS = 6000;
  private readonly tabId = `tab-${Math.random().toString(36).slice(2)}-${Date.now()}`;
  private isLockOwner = true;
  private lockWarningShown = false;

  private readonly onBeforeUnload = (): void => {
    this.saveState();
    this.releaseTabLock();
  };

  // O4: además de beforeunload, `pagehide` cubre cierres anormales en mobile.
  private readonly onPageHide = (): void => {
    this.saveState();
    this.releaseTabLock();
  };

  // O4 + O1: al ocultar se guarda; al volver se acredita el tiempo suspendido.
  private readonly onVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden') {
      this.saveState();
      this.releaseTabLock();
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
    const loadStatus = this.loadState(false);
    this.lastTickAt = Date.now();
    this.ensureTabLock(this.lastTickAt);
    const milestoneMessages = checkCpsMilestones(this.state);
    if (milestoneMessages.length) {
      // Emití el CPS con hitos aunque no haya offline, y antes del catch-up.
      this.gameStateService.setState({ ...this.state });
      this.milestone.set(milestoneMessages[milestoneMessages.length - 1]);
      this.pushLog(milestoneMessages);
    }
    this.catchUpOffline();
    if (this.pendingLoadMessages.length) {
      this.pushLog(this.pendingLoadMessages);
      this.pendingLoadMessages = [];
    }
    this.syncNarrationTrackers();
    if (loadStatus === 'loaded') {
      this.narrateLoadedGame();
    } else {
      this.narrateOpening();
    }
  }

  get state(): GameState {
    return this.gameStateService.state();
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

  pushLog(lines: string[]): void {
    if (!lines.length) return;
    this.log.update(current => {
      const next = [...current, ...lines];
      return next.length > GameEngineService.MAX_LOG_LINES
        ? next.slice(next.length - GameEngineService.MAX_LOG_LINES)
        : next;
    });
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
      if (result.load) loadStatus = this.loadState(true);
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
        messages = [...messages, ...describeLoadedGame(this.state)];
      } else if (loadStatus === 'corrupt') {
        messages = [...this.pendingLoadMessages];
      } else {
        messages = [...messages, '💾 Todavía no hay ningún guardado.'];
      }
      this.pendingLoadMessages = [];
    }
    if (result.checkpoint && !this.lastSaveSucceeded) {
      messages = ['⚠️ No se guardó el checkpoint: otra pestaña tiene el guardado activo. Cerrá esta pestaña o esperá a que se libere.'];
    }
    if (result.clearLog) {
      this.log.set([]);
    } else if (!result.reset) {
      this.pushLog(messages);
    }
    return messages;
  }

  tick(now = Date.now()): void {
    const state = this.state;
    const messages: string[] = [];

    this.ensureTabLock(now);
    // O1: si el reloj saltó respecto del último tick, acreditá el tiempo
    // ausente una sola vez. El tick normal de abajo suma su propio segundo.
    if (this.lastTickAt !== null && now - this.lastTickAt > 1000) {
      const recovered = applySuspendedCatchUp(state, this.lastTickAt, now);
      if (recovered.length) messages.push(...recovered);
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
    state.currentDialogueIndex = getLatestDialogueIndex(state);
    if (state.currentDialogueIndex > previousDialogue) {
      const dialogue = DIALOGUES[state.currentDialogueIndex];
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
  private catchUpOffline(): void {
    const messages = applyOfflineProgress(this.state, Date.now());
    if (!messages.length) return;
    this.gameStateService.setState({ ...this.state });
    this.pushLog(messages);
    this.saveState();
  }

  // O1: catch-up al volver a la pestaña, sin duplicar el del tick.
  private catchUpSuspended(now = Date.now()): void {
    if (this.lastTickAt === null) {
      this.lastTickAt = now;
      return;
    }
    const messages = applySuspendedCatchUp(this.state, this.lastTickAt, now);
    if (!messages.length) return;
    this.lastTickAt = now;
    this.gameStateService.setState({ ...this.state });
    this.pushLog(messages);
    this.saveState(now);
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
    this.pushLog(describeLoadedGame(this.state));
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
    try {
      const state = deserializeState(json);
      this.gameStateService.setState(state);
      this.lastTickAt = Date.now();
      this.saveState();
      return true;
    } catch {
      return false;
    }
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

  private loadState(preferCheckpoint = false): LoadStatus {
    this.pendingLoadMessages = [];
    const auto = this.saveLoadService.load();
    const checkpoint = this.saveLoadService.loadCheckpoint();
    const candidates = preferCheckpoint ? [checkpoint, auto] : [auto, checkpoint];
    const corrupt: string[] = [];
    for (const raw of candidates) {
      if (raw === null) continue;
      try {
        this.gameStateService.setState(deserializeState(raw));
        // Una carga explícita no debe volver a cobrar offline si la pestaña se
        // recarga antes del próximo autosave.
        if (preferCheckpoint) this.state.lastSeen = Date.now();
        this.lastTickAt = Date.now();
        if (corrupt.length) {
          this.reportCorrupt(corrupt, 'Se recuperó el otro slot.');
        }
        return 'loaded';
      } catch {
        corrupt.push(raw);
      }
    }
    if (corrupt.length) {
      this.reportCorrupt(corrupt, 'Empezamos una partida nueva.');
      this.saveLoadService.clear();
      this.gameStateService.setState(createInitialState());
      this.lastTickAt = Date.now();
      return 'corrupt';
    }
    return 'none';
  }

  // O3: conserva el raw dañado y avisa con una ruta concreta.
  private reportCorrupt(raws: string[], outcome: string): void {
    const keys: string[] = [];
    for (const raw of raws) {
      try {
        keys.push(this.saveLoadService.saveCorrupt(raw));
      } catch {
        keys.push('(no se pudo conservar la copia)');
      }
    }
    this.pendingLoadMessages.push(
      `⚠️ El guardado estaba dañado y no se pudo cargar. Conservamos una copia en ${keys.join(', ')}. ${outcome}`
    );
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
      this.warnOtherTab();
      return false;
    }
    try {
      localStorage.setItem(GameEngineService.TAB_LOCK_KEY, JSON.stringify({ id: this.tabId, ts: now }));
    } catch {
      // Sin storage disponible igual se juega, pero no hay lock que cuidar.
    }
    this.isLockOwner = true;
    this.lockWarningShown = false;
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
      '⚠️ Otra pestaña de Coffee World está abierta y es la que guarda. Esta pestaña no autoguarda para no pisar la partida.'
    ]);
  }
}
