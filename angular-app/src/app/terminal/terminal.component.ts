import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  computed,
  effect,
  inject,
  signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GameEngineService } from '../game-engine/game-engine.service';
import {
  calculateEffectiveCPS,
  formatFridayLevel,
  getActProgress,
  getCpsMultiplier,
  getCurrentAct,
  getPlayerMaxHealth,
  getRequiredFridayPoints,
  getThursdayClock,
  isFridayActive,
  type GameState
} from '../game-engine/game-engine';
import {
  DONATE_CPS_BONUS,
  FIGHT_COOLDOWN_BOSS_MS,
  FIGHT_COOLDOWN_MONSTER_MS,
  FO_MAX,
  WORK_COOLDOWN_MS,
  actByNumber
} from '../game-engine/content';
import { Suggestion, suggestCommands, suggestCommandsWithOverflow } from './completions';
import { formatEffective, formatMultiplier, formatNumber } from './format';
import { buildLogBlocks } from './log-view';
import { LiveAnnouncer } from './announcer';
import { buildObjective } from './objective';

const VISIBLE_LOG_LIMIT = 1000;
const PINNED_THRESHOLD = 8;
// M4: agrupa el conteo de sugerencias mientras se tipea; un anuncio por pausa.
const SUGGESTION_ANNOUNCE_DEBOUNCE_MS = 400;
// O11: un paste gigante no debe congelar la UI ni mandar basura al motor.
const MAX_INPUT_LENGTH = 2000;
// O16: guía breve cuando el jugador lleva mucho tiempo sin escribir nada.
const IDLE_GUIDE_MS = 60 * 60 * 1000;
// O11×O27: importar recibe un JSON de save (>2.000 chars); solo se le pone
// un techo de seguridad alto.
const MAX_IMPORT_LENGTH = 1_000_000;
const IMPORT_PREFIX = /^(?:importar|import)\s/i;
const EMPTY_INPUT_HINT = '✍️ No escribiste nada. Para empezar, escribí "work". Para ver todo, "ayuda".';
const DESKTOP_PLACEHOLDER = 'escribí un comando (help)';
const MOBILE_PLACEHOLDER = 'escribí un comando';

interface SuggestionNavigation {
  readonly base: string;
  readonly candidates: readonly Suggestion[];
  readonly index: number;
}

@Component({
  selector: 'app-terminal',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './terminal.component.html',
  styleUrls: ['./terminal.component.css']
})
export class TerminalComponent implements AfterViewInit, OnDestroy {
  protected readonly engine = inject(GameEngineService);
  // A11Y: coordina las dos regiones polite (M1, B2, B4).
  private readonly announcer = new LiveAnnouncer();
  protected readonly liveMessage = this.announcer.main;
  protected readonly thursdayHudMessage = this.announcer.hud;
  protected readonly command = signal('');
  protected readonly inputLimitNotice = signal<string | null>(null);
  private readonly compactMedia = compactMediaQuery();
  protected readonly isCompact = signal(this.compactMedia?.matches ?? false);
  private readonly onCompactChange = (event: MediaQueryListEvent): void => {
    this.isCompact.set(event.matches);
  };
  private readonly touchMedia = touchMediaQuery();
  protected readonly isTouch = signal(this.touchMedia?.matches ?? false);
  private readonly onTouchChange = (event: MediaQueryListEvent): void => {
    this.isTouch.set(event.matches);
  };

  protected readonly hudLines = computed(() => {
    const state = this.engine.state;
    const now = Date.now();
    const act = getCurrentAct(state);
    const progress = Math.floor(getActProgress(state) * 100);
    const campaignComplete = state.defeatedBosses.length >= state.bosses.length;
    const actLabel = campaignComplete
      ? `🏆 Post-game · ${formatFridayLevel(state.fridayLevel)}`
      : `Acto ${act}: ${actByNumber(act).name} · Progreso al jefe: ${progress}%`;
    const donating = now < state.donateEndTime;
    const effectiveCps = calculateEffectiveCPS(state, now);
    const multiplier = getCpsMultiplier(state) * (donating ? 1 + DONATE_CPS_BONUS : 1);
    const cpsCompact = `CPS: ${formatEffective(effectiveCps)}${multiplier === 1 ? '' : ` (×${formatMultiplier(multiplier)})`}`;
    const coffee = formatNumber(Math.floor(state.coffee));
    const hp = `${state.playerHealth}/${getPlayerMaxHealth(state)}`;

    const donateRemaining = Math.ceil((state.donateEndTime - now) / 1000);
    if (this.isCompact()) {
      const lines = [
        `Café: ${coffee} · ${cpsCompact} · ❤️ Vida: ${hp}`,
        actLabel
      ];
      if (donateRemaining > 0) {
        lines.push(`☕ Donación activa: +25% CPS (${donateRemaining}s restantes)`);
      }
      if (state.thursdayModeUnlocked) {
        lines.push(this.thursdayHudLine(state, now));
      }
      return lines;
    }

    const cpsLabel = multiplier === 1
      ? `CPS: ${formatEffective(effectiveCps)}`
      : `CPS: ${formatEffective(effectiveCps)} (×${formatMultiplier(multiplier)})`;
    const lines = [
      `Café: ${coffee} · ${cpsLabel} · ❤️ Vida: ${hp} · ${actLabel}`
    ];
    if (donateRemaining > 0) {
      lines.push(`☕ Donación activa: +25% CPS (${donateRemaining}s restantes)`);
    }
    if (state.thursdayModeUnlocked) {
      lines.push(this.thursdayHudLine(state, now));
    }
    return lines;
  });

  // D-P0-3: durante el Finde la línea del Jueves se REEMPLAZA por el temporizador
  // del Finde (no se suma). Al terminar vuelve al reloj/puntos del Jueves.
  private thursdayHudLine(state: GameState, now: number): string {
    if (isFridayActive(state, now)) {
      const remaining = Math.max(0, Math.ceil((state.fridayEndTime - now) / 1000));
      const minutes = String(Math.floor(remaining / 60)).padStart(2, '0');
      const seconds = String(remaining % 60).padStart(2, '0');
      return this.isCompact()
        ? `🍹 Finde ×3 · ${minutes}:${seconds}`
        : `🍹 BUEN FINDE · CPS ×3 · quedan ${minutes}:${seconds}`;
    }
    const clock = getThursdayClock(state);
    return this.isCompact()
      ? `⏰ ${clock} · ${state.buenFindePoints}/${getRequiredFridayPoints(state)} pts`
      : `⏰ Jueves ${clock} · Puntos: ${state.buenFindePoints}/${getRequiredFridayPoints(state)} pts`;
  }

  protected readonly objective = computed(() => buildObjective(this.engine.state));
  protected readonly objectiveLabel = computed(() =>
    this.isCompact() ? this.objective().mobile : this.objective().desktop
  );
  protected readonly placeholder = computed(() =>
    this.isCompact() ? MOBILE_PLACEHOLDER : DESKTOP_PLACEHOLDER
  );
  protected readonly completionHint = computed(() =>
    this.isTouch() || this.isCompact() ? 'Tocá para completar' : 'Tab completa'
  );

  protected readonly visibleLines = computed(() =>
    this.engine.log().slice(-VISIBLE_LOG_LIMIT)
  );

  // O20: la misma salida se agrupa en encabezados y listas semánticas, sin
  // perder el `<pre>` que conserva el formato visual de la terminal.
  protected readonly visibleBlocks = computed(() => buildLogBlocks(this.visibleLines()));

  // UX-06 / CD-02/03/07/08: indicadores vivos junto al prompt.
  protected readonly cooldownHints = computed(() => {
    this.clockTick();
    const state = this.engine.state;
    const now = Date.now();
    const workRemaining = WORK_COOLDOWN_MS - (now - state.lastWorkTime);
    const hints = [
      workRemaining > 0
        ? `⏳ Podés trabajar en ${Math.ceil(workRemaining / 1000)}s`
        : '✅ Trabajo listo'
    ];
    if (state.currentMonster || state.currentBoss) {
      const cooldown = state.currentBoss ? FIGHT_COOLDOWN_BOSS_MS : FIGHT_COOLDOWN_MONSTER_MS;
      const fightRemaining = cooldown - (now - state.lastFightTime);
      hints.push(fightRemaining > 0
        ? `⏳ Pelea en ${Math.ceil(fightRemaining / 1000)}s`
        : '✅ Pelear listo');
    }
    return hints.join(' · ');
  });

  private readonly suggestionNavigation = signal<SuggestionNavigation | null>(null);
  private readonly showSuggestions = signal(false);

  private readonly suggestionResult = computed(() => {
    const navigation = this.suggestionNavigation();
    if (navigation) return { items: navigation.candidates, remaining: 0 };
    if (!this.showSuggestions()) return { items: [], remaining: 0 };
    return suggestCommandsWithOverflow(this.command(), this.engine.state);
  });

  protected readonly suggestions = computed(() => this.suggestionResult().items);
  protected readonly suggestionOverflow = computed(() => this.suggestionResult().remaining);

  protected readonly activeSuggestionIndex = computed(() =>
    this.suggestionNavigation()?.index ?? 0
  );

  protected suggestionId(index: number): string {
    return `command-suggestion-${index}`;
  }

  protected readonly activeSuggestionId = computed(() => {
    const items = this.suggestions();
    if (!items.length) return null;
    const index = this.activeSuggestionIndex();
    return index >= 0 && index < items.length ? this.suggestionId(index) : null;
  });

  protected readonly suggestionAnnouncement = computed(() => {
    const count = this.suggestions().length;
    return count === 0 ? '' : count === 1 ? '1 sugerencia' : `${count} sugerencias`;
  });

  // Hitos de CPS: toast no modal ~3s + flash del CPS ~800ms.
  protected readonly toast = signal<string | null>(null);
  protected readonly cpsFlash = signal(false);
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  private statusTimer: ReturnType<typeof setInterval> | null = null;
  private suggestionTimer: ReturnType<typeof setTimeout> | null = null;
  private lastStatusKey = '';
  private lastAnnouncedId = 0;
  private lastActivityAt = Date.now();
  private idleGuideShown = false;
  private lastWorkAvailable: boolean | null = null;
  private lastFightAvailable: boolean | null = null;
  // M3: en combate el cooldown de 1 s vuelve a marcar "listo" tras cada ataque.
  // Se anuncia una sola vez por enemigo, no en cada ciclo.
  private fightEngagementKey: string | null = null;
  private fightReadyAnnounced = false;

  private stableObjective(): string {
    return this.objectiveLabel().replace(/\s*\([\d.,]+\/[\d.,]+\)/g, '');
  }

  private statusKey(): string {
    return `${this.stableObjective()}|${this.lowHealth() ? 'low' : 'ok'}`;
  }

  private refreshStatusAnnouncement(): void {
    const key = this.statusKey();
    if (key === this.lastStatusKey) return;
    this.lastStatusKey = key;
    const low = this.lowHealth() ? ' · ⚠️ Vida baja: salí/curate' : '';
    this.announcer.announceMain(`${this.stableObjective()}${low}`);
  }

  // O16: si el jugador lleva una hora sin escribir, se le recuerda el próximo
  // paso (el objetivo ya visible). Se muestra una sola vez hasta que vuelva a
  // interactuar; es una guía, no un modal ni una interrupción.
  protected maybeGuideIdle(now = Date.now()): void {
    if (this.idleGuideShown) return;
    if (now - this.lastActivityAt < IDLE_GUIDE_MS) return;
    this.idleGuideShown = true;
    this.engine.pushLog([
      `💡 Hace un rato que no jugás. Próximo paso: ${this.objectiveLabel()} (escribí "ayuda" si necesitás una mano).`
    ]);
  }

  private registerActivity(): void {
    this.lastActivityAt = Date.now();
    this.idleGuideShown = false;
  }

  // B2: anuncia solo cambios significativos del Jueves/Finde (puntos, umbral, nivel,
  // FO y estado Finde/Jueves). El countdown queda solo en el HUD visual para no
  // saturar al lector de pantalla con un anuncio por tick.
  private thursdayHudAnnouncement(state: GameState, now: number): string {
    const favorOficina = `Favor de Oficina: ${state.favorOficina}/${FO_MAX}`;
    if (isFridayActive(state, now)) {
      return `Buen Finde · CPS ×3 · ${formatFridayLevel(state.fridayLevel)} · ${favorOficina}`;
    }
    return `Jueves · Puntos: ${state.buenFindePoints}/${getRequiredFridayPoints(state)} · ${formatFridayLevel(state.fridayLevel)} · ${favorOficina}`;
  }

  private refreshThursdayHud(): void {
    const state = this.engine.state;
    if (!state.thursdayModeUnlocked) {
      this.announcer.clearHud();
      return;
    }
    this.announcer.announceHud(this.thursdayHudAnnouncement(state, Date.now()));
  }

  protected readonly lowHealth = computed(() => {
    const state = this.engine.state;
    const max = getPlayerMaxHealth(state);
    return max > 0 && state.playerHealth / max < 0.3;
  });

  @ViewChild('scrollback') private scrollback?: ElementRef<HTMLElement>;
  @ViewChild('cliInput') private cliInput?: ElementRef<HTMLInputElement>;

  private readonly clockTick = signal(0);
  private clockTimer: ReturnType<typeof setInterval> | null = null;
  private readonly history: string[] = [];
  private historyIndex = -1;
  private draft = '';
  private isPinned = true;

  constructor() {
    this.compactMedia?.addEventListener('change', this.onCompactChange);
    this.touchMedia?.addEventListener('change', this.onTouchChange);
    // A1: la hidratación del motor ya ocurrió; ignoramos su último lote en el
    // efecto de runtime para no duplicar el anuncio inicial.
    this.lastAnnouncedId = this.engine.announcement()?.id ?? 0;
    effect(() => {
      const announcement = this.engine.announcement();
      if (!announcement || announcement.id <= this.lastAnnouncedId) return;
      this.lastAnnouncedId = announcement.id;
      this.announcer.announceMain(announcement.text);
    });
    effect(() => {
      // La lectura del log mantiene el autoscroll reactivo.
      this.engine.log();
      if (this.isPinned) this.scrollToBottom();
    });
    effect(() => {
      // M4: se agrupa el conteo de sugerencias; solo se anuncia la última
      // pausa de tipeo, no cada tecla.
      const announcement = this.suggestionAnnouncement();
      if (this.suggestionTimer !== null) {
        clearTimeout(this.suggestionTimer);
        this.suggestionTimer = null;
      }
      if (!announcement) return;
      this.suggestionTimer = setTimeout(() => {
        this.suggestionTimer = null;
        if (this.showSuggestions() && this.suggestions().length) {
          this.announcer.announceMain(announcement);
        }
      }, SUGGESTION_ANNOUNCE_DEBOUNCE_MS);
    });
    effect(() => this.refreshThursdayHud());
    effect(() => {
      const message = this.engine.milestone();
      if (!message) return;
      this.toast.set(message);
      this.cpsFlash.set(true);
      if (this.toastTimer !== null) clearTimeout(this.toastTimer);
      if (this.flashTimer !== null) clearTimeout(this.flashTimer);
      this.toastTimer = setTimeout(() => this.toast.set(null), 3000);
      this.flashTimer = setTimeout(() => this.cpsFlash.set(false), 800);
    });
  }

  ngAfterViewInit(): void {
    this.engine.start();
    // UX-06: los indicadores ⏳/✅ se refrescan varias veces por segundo, no al tick de 1 s.
    this.clockTimer = setInterval(() => {
      this.clockTick.update(value => value + 1);
      this.refreshCooldownAnnouncements();
    }, 250);
    // A1: anuncia una sola vez lo que ya estaba hidratado (banner de carga,
    // offline y hitos). Se consume antes del objetivo para no pisarlo.
    const initial = this.engine.consumeInitialAnnouncement().join('\n').trim();
    if (initial) {
      this.lastStatusKey = this.statusKey();
      this.announcer.announceMain(initial);
    }
    this.refreshStatusAnnouncement();
    this.syncCooldownAvailability();
    this.statusTimer = setInterval(() => {
      this.refreshStatusAnnouncement();
      this.maybeGuideIdle();
    }, 1500);
    // B3: en touch/mobile no abrimos el teclado virtual al cargar.
    if (!this.isTouch()) this.focusInput();
    this.scrollToBottom();
  }

  ngOnDestroy(): void {
    if (this.clockTimer !== null) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
    if (this.statusTimer !== null) {
      clearInterval(this.statusTimer);
      this.statusTimer = null;
    }
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (this.flashTimer !== null) {
      clearTimeout(this.flashTimer);
      this.flashTimer = null;
    }
    if (this.suggestionTimer !== null) {
      clearTimeout(this.suggestionTimer);
      this.suggestionTimer = null;
    }
    this.compactMedia?.removeEventListener('change', this.onCompactChange);
    this.touchMedia?.removeEventListener('change', this.onTouchChange);
    this.engine.stop();
  }

  // M3: el cooldown era solo visual; se anuncia cuando la acción vuelve a estar
  // disponible. Se inicializa con el estado actual para no hablar al montar.
  private syncCooldownAvailability(): void {
    const state = this.engine.state;
    const now = Date.now();
    this.lastWorkAvailable = now - state.lastWorkTime >= WORK_COOLDOWN_MS;
    this.fightEngagementKey = this.fightEnemyKey(state);
    this.lastFightAvailable = this.fightAvailable(state, now);
    this.fightReadyAnnounced = false;
  }

  private fightEnemyKey(state: GameState): string | null {
    if (state.currentBoss) return `boss:${state.currentBoss.name}`;
    if (state.currentMonster) {
      const dungeon = state.currentDungeonKey ?? '';
      const { x, y, name } = state.currentMonster;
      return `monster:${dungeon}:${x},${y}:${name}`;
    }
    return null;
  }

  private fightAvailable(state: GameState, now: number): boolean | null {
    if (!state.currentMonster && !state.currentBoss) return null;
    const cooldown = state.currentBoss ? FIGHT_COOLDOWN_BOSS_MS : FIGHT_COOLDOWN_MONSTER_MS;
    return now - state.lastFightTime >= cooldown;
  }

  private refreshCooldownAnnouncements(): void {
    const state = this.engine.state;
    const now = Date.now();
    const workAvailable = now - state.lastWorkTime >= WORK_COOLDOWN_MS;
    if (this.lastWorkAvailable !== null && workAvailable && !this.lastWorkAvailable) {
      this.announcer.announceMain('✅ Trabajo listo');
    }
    this.lastWorkAvailable = workAvailable;

    const key = this.fightEnemyKey(state);
    if (key === null) {
      // Fuera de combate se olvida el enemigo: el próximo encuentro sí avisa.
      this.fightEngagementKey = null;
      this.lastFightAvailable = null;
      this.fightReadyAnnounced = false;
      return;
    }

    const fightAvailable = this.fightAvailable(state, now) ?? false;
    if (key !== this.fightEngagementKey) {
      // Nuevo enemigo: se registra el estado sin anunciar; solo la transición
      // posterior a listo se anuncia.
      this.fightEngagementKey = key;
      this.lastFightAvailable = fightAvailable;
      this.fightReadyAnnounced = false;
      return;
    }

    if (fightAvailable && !this.lastFightAvailable && !this.fightReadyAnnounced) {
      this.announcer.announceMain('✅ Pelear listo');
      this.fightReadyAnnounced = true;
    }
    this.lastFightAvailable = fightAvailable;
  }

  protected onScroll(): void {
    const element = this.scrollback?.nativeElement;
    if (!element) return;
    this.isPinned = element.scrollTop + element.clientHeight >= element.scrollHeight - PINNED_THRESHOLD;
  }

  protected onFocus(): void {
    this.isPinned = true;
    const input = this.cliInput?.nativeElement;
    if (input && typeof input.scrollIntoView === 'function') {
      input.scrollIntoView({ block: 'nearest' });
    }
    this.scrollToBottom();
  }

  protected onCommandChange(value: string): void {
    if (IMPORT_PREFIX.test(value)) {
      if (value.length > MAX_IMPORT_LENGTH) {
        this.inputLimitNotice.set(`⚠️ La importación se recortó a ${MAX_IMPORT_LENGTH} caracteres.`);
        this.command.set(value.slice(0, MAX_IMPORT_LENGTH));
      } else {
        this.inputLimitNotice.set(null);
        this.command.set(value);
      }
    } else if (value.length > MAX_INPUT_LENGTH) {
      this.inputLimitNotice.set(`⚠️ El comando se recortó a ${MAX_INPUT_LENGTH} caracteres.`);
      this.command.set(value.slice(0, MAX_INPUT_LENGTH));
    } else {
      this.inputLimitNotice.set(null);
      this.command.set(value);
    }
    this.suggestionNavigation.set(null);
    this.showSuggestions.set(true);
  }

  protected onKeydown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowUp':
      case 'ArrowDown': {
        event.preventDefault();
        const direction = event.key === 'ArrowUp' ? -1 : 1;
        if (!this.navigateSuggestions(direction)) this.recallHistory(direction);
        return;
      }
      case 'Tab':
        // Solo se completa con la lista abierta; sin ella, Tab sale del input.
        if (event.shiftKey || !(this.showSuggestions() && this.suggestions().length)) return;
        event.preventDefault();
        this.applyCompletion();
        return;
      case 'Escape':
        this.showSuggestions.set(false);
        this.suggestionNavigation.set(null);
        return;
      default:
        return;
    }
  }

  protected submit(): void {
    const raw = this.command().trim();
    const value = IMPORT_PREFIX.test(raw) ? raw.slice(0, MAX_IMPORT_LENGTH) : raw.slice(0, MAX_INPUT_LENGTH);
    this.inputLimitNotice.set(null);
    if (!value) {
      this.engine.pushLog([EMPTY_INPUT_HINT]);
      this.command.set('');
      this.suggestionNavigation.set(null);
      this.showSuggestions.set(false);
      this.isPinned = true;
      this.focusInput();
      this.scrollToBottom();
      return;
    }
    this.rememberCommand(value);
    this.registerActivity();
    this.engine.pushLog([`> ${value}`]);
    this.runCommand(value);
    this.clockTick.update(value => value + 1);
    this.command.set('');
    this.historyIndex = -1;
    this.draft = '';
    this.suggestionNavigation.set(null);
    this.showSuggestions.set(false);
    this.isPinned = true;
    this.scrollToBottom();
  }

  protected chooseSuggestion(suggestion: Suggestion): void {
    this.command.set(suggestion.value);
    this.suggestionNavigation.set(null);
    this.showSuggestions.set(false);
    this.isPinned = true;
    // O16: en mobile/touch un toque en la sugerencia ejecuta el comando; en
    // escritorio el click solo completa el input y conserva Tab/flechas.
    if (this.isTouch() || this.isCompact()) {
      this.submit();
      return;
    }
    this.registerActivity();
    this.focusInput();
    this.scrollToBottom();
  }

  private navigateSuggestions(direction: -1 | 1): boolean {
    const navigation = this.suggestionNavigation();
    if (navigation) {
      const index = (navigation.index + direction + navigation.candidates.length) % navigation.candidates.length;
      this.suggestionNavigation.set({ ...navigation, index });
      this.command.set(navigation.candidates[index].value);
      return true;
    }

    const candidates = this.suggestions();
    if (!candidates.length) return false;

    const index = direction === -1 ? candidates.length - 1 : 0;
    this.suggestionNavigation.set({ base: this.command(), candidates, index });
    this.command.set(candidates[index].value);
    return true;
  }

  private recallHistory(direction: -1 | 1): void {
    if (!this.history.length) return;
    this.suggestionNavigation.set(null);
    this.showSuggestions.set(false);

    if (direction === -1) {
      if (this.historyIndex === -1) {
        this.draft = this.command();
        this.historyIndex = this.history.length;
      }
      if (this.historyIndex > 0) {
        this.historyIndex -= 1;
        this.command.set(this.history[this.historyIndex]);
      }
      return;
    }

    if (this.historyIndex === -1) return;
    if (this.historyIndex < this.history.length - 1) {
      this.historyIndex += 1;
      this.command.set(this.history[this.historyIndex]);
      return;
    }
    this.historyIndex = -1;
    this.command.set(this.draft);
  }

  private applyCompletion(): void {
    this.suggestionNavigation.set(null);
    // Cerrar la lista: el próximo Tab sale del input (no atrapa el foco).
    this.showSuggestions.set(false);
    const candidates = suggestCommands(this.command(), this.engine.state)
      .filter(suggestion => !suggestion.description.includes('🔒'))
      .map(suggestion => suggestion.value);
    if (!candidates.length) return;
    this.command.set(candidates[0]);
  }

  private rememberCommand(value: string): void {
    if (this.history[this.history.length - 1] === value) return;
    this.history.push(value);
  }

  private focusInput(): void {
    const input = this.cliInput?.nativeElement;
    if (input && typeof input.focus === 'function') input.focus();
  }

  // `clear` y `history` viven en el motor (§9.3): la terminal solo aplica `clearLog`.
  private runCommand(value: string): void {
    this.engine.execute(value, this.history);
  }

  private scrollToBottom(): void {
    queueMicrotask(() => {
      const element = this.scrollback?.nativeElement;
      if (element) element.scrollTop = element.scrollHeight;
    });
  }
}

function compactMediaQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia('(max-width: 639px)');
}

function touchMediaQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia('(pointer: coarse)');
}
