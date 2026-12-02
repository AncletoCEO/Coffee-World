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
  getActProgress,
  getCpsMultiplier,
  getCurrentAct,
  getPlayerMaxHealth,
  getRequiredFridayPoints,
  getThursdayClock
} from '../game-engine/game-engine';
import {
  FIGHT_COOLDOWN_BOSS_MS,
  FIGHT_COOLDOWN_MONSTER_MS,
  WORK_COOLDOWN_MS,
  actByNumber
} from '../game-engine/content';
import { Suggestion, suggestCommands, suggestCommandsWithOverflow } from './completions';
import { formatMultiplier, formatNumber } from './format';
import { classifyLine } from './line-format';
import { buildObjective } from './objective';

const VISIBLE_LOG_LIMIT = 1000;
const PINNED_THRESHOLD = 8;
const EMPTY_INPUT_HINT = '✍️ No escribiste nada. Para empezar, escribí "work". Para ver todo, "ayuda".';
const DESKTOP_PLACEHOLDER = 'escribí un comando (help)';
const MOBILE_PLACEHOLDER = 'escribí un comando';

interface CompletionCycle {
  readonly base: string;
  readonly candidates: readonly string[];
  readonly index: number;
  readonly current: string;
}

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
  protected readonly classifyLine = classifyLine;
  protected readonly command = signal('');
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
    const act = getCurrentAct(state);
    const progress = Math.floor(getActProgress(state) * 100);
    const effectiveCps = calculateEffectiveCPS(state);
    const multiplier = getCpsMultiplier(state);
    const coffee = formatNumber(Math.floor(state.coffee));
    const hp = `${state.playerHealth}/${getPlayerMaxHealth(state)}`;

    if (this.isCompact()) {
      const lines = [
        `Café: ${coffee} · CPS: ${formatNumber(effectiveCps)} · ❤️ Vida: ${hp}`,
        `Acto ${act}: ${actByNumber(act).name} (${progress}%)`
      ];
      if (state.thursdayModeUnlocked) {
        lines.push(`⏰ ${getThursdayClock(state)} · ${state.buenFindePoints}/${getRequiredFridayPoints(state)}`);
      }
      return lines;
    }

    const cpsLabel = multiplier === 1
      ? `CPS: ${formatNumber(effectiveCps)}`
      : `CPS: ${formatNumber(effectiveCps)} (×${formatMultiplier(multiplier)})`;
    const lines = [
      `Café: ${coffee} · ${cpsLabel} · ❤️ Vida: ${hp} · Acto ${act}: ${actByNumber(act).name} (${progress}%)`
    ];
    if (state.thursdayModeUnlocked) {
      lines.push(`⏰ Jueves ${getThursdayClock(state)} · Puntos: ${state.buenFindePoints}/${getRequiredFridayPoints(state)}`);
    }
    return lines;
  });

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

  // A11Y-01: la región viva anuncia solo la salida, nunca el eco `>` del comando.
  protected readonly lastLine = computed(() => {
    const lines = this.visibleLines();
    for (let index = lines.length - 1; index >= 0; index--) {
      if (!lines[index].startsWith('>')) return lines[index];
    }
    return '';
  });

  // UX-06 / CD-02/03/07/08: indicadores vivos junto al prompt.
  protected readonly cooldownHints = computed(() => {
    this.clockTick();
    const state = this.engine.state;
    const now = Date.now();
    const workRemaining = WORK_COOLDOWN_MS - (now - state.lastWorkTime);
    const hints = [
      workRemaining > 0
        ? `⏳ Trabajo en ${Math.ceil(workRemaining / 1000)}s`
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
    return count ? `${count} sugerencias` : '';
  });

  // A11Y: una sola región polite; solo cambios significativos (paso/acto/vida baja).
  protected readonly liveMessage = signal('');
  private statusTimer: ReturnType<typeof setInterval> | null = null;
  private lastStatusKey = '';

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
    this.liveMessage.set(`${this.stableObjective()}${low}`);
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
  private lastLogLength = 0;
  private readonly history: string[] = [];
  private historyIndex = -1;
  private draft = '';
  private completionCycle: CompletionCycle | null = null;
  private isPinned = true;

  constructor() {
    this.compactMedia?.addEventListener('change', this.onCompactChange);
    this.touchMedia?.addEventListener('change', this.onTouchChange);
    this.lastLogLength = this.engine.log().length;
    effect(() => {
      const lines = this.engine.log();
      if (lines.length !== this.lastLogLength) {
        const grew = lines.length > this.lastLogLength;
        this.lastLogLength = lines.length;
        if (grew) {
          const line = this.lastLine();
          if (line) this.liveMessage.set(line);
        }
      }
      if (this.isPinned) this.scrollToBottom();
    });
    effect(() => {
      const announcement = this.suggestionAnnouncement();
      if (announcement) this.liveMessage.set(announcement);
    });
  }

  ngAfterViewInit(): void {
    this.engine.start();
    // UX-06: los indicadores ⏳/✅ se refrescan varias veces por segundo, no al tick de 1 s.
    this.clockTimer = setInterval(() => this.clockTick.update(value => value + 1), 250);
    this.refreshStatusAnnouncement();
    this.statusTimer = setInterval(() => this.refreshStatusAnnouncement(), 1500);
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
    this.compactMedia?.removeEventListener('change', this.onCompactChange);
    this.touchMedia?.removeEventListener('change', this.onTouchChange);
    this.engine.stop();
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
    this.command.set(value);
    this.suggestionNavigation.set(null);
    this.showSuggestions.set(true);
    this.completionCycle = null;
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
        // No atrapar Tab sin sugerencias: permite Shift+Tab y salir del input.
        if (event.shiftKey || (!this.suggestions().length && !this.completionCycle)) return;
        event.preventDefault();
        this.applyCompletion();
        return;
      default:
        return;
    }
  }

  protected submit(): void {
    const value = this.command().trim();
    if (!value) {
      this.engine.pushLog([EMPTY_INPUT_HINT]);
      this.command.set('');
      this.completionCycle = null;
      this.suggestionNavigation.set(null);
      this.showSuggestions.set(false);
      this.isPinned = true;
      this.focusInput();
      this.scrollToBottom();
      return;
    }
    this.rememberCommand(value);
    this.engine.pushLog([`> ${value}`]);
    this.runCommand(value);
    this.clockTick.update(value => value + 1);
    this.command.set('');
    this.historyIndex = -1;
    this.draft = '';
    this.completionCycle = null;
    this.suggestionNavigation.set(null);
    this.showSuggestions.set(false);
    this.isPinned = true;
    this.scrollToBottom();
  }

  protected chooseSuggestion(suggestion: Suggestion): void {
    this.command.set(suggestion.value);
    this.completionCycle = null;
    this.suggestionNavigation.set(null);
    this.showSuggestions.set(false);
    this.isPinned = true;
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
    this.completionCycle = null;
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
    this.showSuggestions.set(false);
    const previous = this.completionCycle;

    // Tab repetido sobre el mismo resultado: cicla la lista original.
    if (previous && previous.current === this.command()) {
      const index = (previous.index + 1) % previous.candidates.length;
      this.completionCycle = {
        base: previous.base,
        candidates: previous.candidates,
        index,
        current: previous.candidates[index]
      };
      this.command.set(previous.candidates[index]);
      return;
    }

    const candidates = suggestCommands(this.command(), this.engine.state)
      .filter(suggestion => !suggestion.description.includes('🔒'))
      .map(suggestion => suggestion.value);
    if (!candidates.length) {
      this.completionCycle = null;
      return;
    }
    this.completionCycle = { base: this.command(), candidates, index: 0, current: candidates[0] };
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
