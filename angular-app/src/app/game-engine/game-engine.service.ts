import { Injectable, OnDestroy, signal } from '@angular/core';
import {
  GameState,
  applyOfflineProgress,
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

@Injectable({
  providedIn: 'root'
})
export class GameEngineService implements OnDestroy {
  public readonly log = signal<string[]>([]);
  public readonly devMode = signal(false);
  public readonly milestone = signal<string | null>(null);

  private interval: ReturnType<typeof setInterval> | null = null;
  private ticksSinceSave = 0;
  private lastAct = 1;
  private lastBossName: string | null = null;
  private beforeUnloadAttached = false;
  private static readonly SAVE_EVERY_TICKS = 15;

  // §9.2: `lastSeen` se guarda al cerrar la pestaña (además de autosave y save manual).
  private readonly onBeforeUnload = (): void => {
    this.saveState();
  };

  constructor(
    private readonly saveLoadService: SaveLoadService,
    private readonly gameStateService: GameStateService
  ) {
    const hasSave = this.loadState();
    const milestoneMessages = checkCpsMilestones(this.state);
    if (milestoneMessages.length) {
      // Emití el CPS con hitos aunque no haya offline, y antes del catch-up.
      this.gameStateService.setState({ ...this.state });
      this.milestone.set(milestoneMessages[milestoneMessages.length - 1]);
      this.pushLog(milestoneMessages);
    }
    this.catchUpOffline();
    this.syncNarrationTrackers();
    if (hasSave) {
      this.narrateLoadedGame();
    } else {
      this.narrateOpening();
    }
  }

  get state(): GameState {
    return this.gameStateService.state();
  }

  ngOnDestroy(): void {
    this.detachBeforeUnload();
  }

  start(): void {
    if (this.interval !== null) return;
    this.interval = setInterval(() => this.tick(), 1000);
    this.attachBeforeUnload();
  }

  stop(): void {
    if (this.interval !== null) {
      clearInterval(this.interval);
      this.interval = null;
    }
    this.detachBeforeUnload();
  }

  pushLog(lines: string[]): void {
    if (!lines.length) return;
    this.log.update(current => [...current, ...lines]);
  }

  // `history` lo pasa la terminal para `history`/`historial` (§9.3).
  execute(input: string, history: readonly string[] = []): string[] {
    const result = runCommand(this.state, input, {
      devMode: this.devMode(),
      now: Date.now(),
      random: Math.random,
      hasSave: () => this.saveLoadService.load() !== null,
      history
    });
    this.applyResult(result);
    // Reflejá el estado en las señales de inmediato (no esperar al tick de 1 s).
    this.gameStateService.setState({ ...this.state });
    // `load` ya recargó el estado: el banner se arma acá para mostrar el save cargado.
    const messages = result.load ? [...result.messages, ...describeLoadedGame(this.state)] : result.messages;
    if (result.clearLog) {
      this.log.set([]);
    } else {
      this.pushLog(messages);
    }
    return messages;
  }

  tick(now = Date.now()): void {
    const state = this.state;
    const messages: string[] = [];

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
    // Anunciar todos los diálogos nuevos: si se cruzan dos umbrales en un tick,
    // no se saltea el intermedio.
    for (let index = previousDialogue + 1; index <= latestDialogue; index++) {
      const dialogue = DIALOGUES[index];
      messages.push(`📧 Nueva historia: "${dialogue.title}" (${dialogue.narrator}).`);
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
      this.saveState();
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

  private applyResult(result: CommandResult): void {
    if (result.devMode) this.devMode.set(true);
    if (result.reset) {
      this.reset();
      return;
    }
    if (result.load) this.loadState();
    if (result.save) this.saveState();
  }

  reset(): void {
    this.stop();
    this.saveLoadService.clear();
    this.gameStateService.reset();
    this.devMode.set(false);
    this.lastAct = 1;
    this.lastBossName = null;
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
      this.saveState();
      return true;
    } catch {
      return false;
    }
  }

  private attachBeforeUnload(): void {
    if (this.beforeUnloadAttached || typeof window === 'undefined') return;
    window.addEventListener('beforeunload', this.onBeforeUnload);
    this.beforeUnloadAttached = true;
  }

  private detachBeforeUnload(): void {
    if (!this.beforeUnloadAttached || typeof window === 'undefined') return;
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    this.beforeUnloadAttached = false;
  }

  private saveState(): void {
    // §9.2: `lastSeen` se persiste en cada save (autosave, save manual y cierre).
    this.state.lastSeen = Date.now();
    this.saveLoadService.save(serializeState(this.state));
  }

  private loadState(): boolean {
    const saved = this.saveLoadService.load();
    if (!saved) return false;
    try {
      this.gameStateService.setState(deserializeState(saved));
      return true;
    } catch {
      this.saveLoadService.clear();
      this.gameStateService.setState(createInitialState());
      return false;
    }
  }
}
