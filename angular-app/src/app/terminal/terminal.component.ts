import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  computed,
  effect,
  inject
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GameEngineService } from '../game-engine/game-engine.service';
import {
  calculateEffectiveCPS,
  getActProgress,
  getCpsMultiplier,
  getCurrentAct,
  getRequiredFridayPoints,
  getThursdayClock
} from '../game-engine/game-engine';
import { actByNumber } from '../game-engine/content';
import { complete } from './completions';
import { formatMultiplier, formatNumber } from './format';
import { classifyLine } from './line-format';

const VISIBLE_LOG_LIMIT = 1000;
const PINNED_THRESHOLD = 8;

interface CompletionCycle {
  readonly base: string;
  readonly candidates: readonly string[];
  readonly index: number;
  readonly current: string;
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
  protected command = '';

  protected readonly hud = computed(() => {
    const state = this.engine.state;
    const act = getCurrentAct(state);
    const progress = Math.floor(getActProgress(state) * 100);
    const effectiveCps = calculateEffectiveCPS(state);
    const multiplier = getCpsMultiplier(state);
    const cpsLabel = multiplier === 1
      ? `CPS: ${formatNumber(effectiveCps)}`
      : `CPS: ${formatNumber(effectiveCps)} (×${formatMultiplier(multiplier)})`;
    const parts = [
      `Café: ${formatNumber(Math.floor(state.coffee))}`,
      cpsLabel,
      `Acto ${act}: ${actByNumber(act).name} (${progress}%)`
    ];
    if (state.thursdayModeUnlocked) {
      parts.push(`⏰ Jueves ${getThursdayClock(state)}`);
      parts.push(`Puntos: ${state.buenFindePoints}/${getRequiredFridayPoints(state)}`);
    }
    return parts.join('  |  ');
  });

  protected readonly visibleLines = computed(() =>
    this.engine.log().slice(-VISIBLE_LOG_LIMIT)
  );

  protected readonly lastLine = computed(() => {
    const lines = this.visibleLines();
    return lines.length ? lines[lines.length - 1] : '';
  });

  @ViewChild('scrollback') private scrollback?: ElementRef<HTMLElement>;
  @ViewChild('cliInput') private cliInput?: ElementRef<HTMLInputElement>;

  private readonly history: string[] = [];
  private historyIndex = -1;
  private draft = '';
  private completionCycle: CompletionCycle | null = null;
  private isPinned = true;

  constructor() {
    effect(() => {
      this.engine.log();
      if (this.isPinned) this.scrollToBottom();
    });
  }

  ngAfterViewInit(): void {
    this.engine.start();
    this.scrollToBottom();
  }

  ngOnDestroy(): void {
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

  protected onKeydown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowUp':
        event.preventDefault();
        this.recallHistory(-1);
        return;
      case 'ArrowDown':
        event.preventDefault();
        this.recallHistory(1);
        return;
      case 'Tab':
        event.preventDefault();
        this.applyCompletion();
        return;
      default:
        return;
    }
  }

  protected submit(): void {
    const value = this.command.trim();
    if (!value) return;
    this.rememberCommand(value);
    this.engine.pushLog([`> ${value}`]);
    this.runCommand(value);
    this.command = '';
    this.historyIndex = -1;
    this.draft = '';
    this.completionCycle = null;
    this.isPinned = true;
    this.scrollToBottom();
  }

  private recallHistory(direction: -1 | 1): void {
    if (!this.history.length) return;

    if (direction === -1) {
      if (this.historyIndex === -1) {
        this.draft = this.command;
        this.historyIndex = this.history.length;
      }
      if (this.historyIndex > 0) {
        this.historyIndex -= 1;
        this.command = this.history[this.historyIndex];
      }
      return;
    }

    if (this.historyIndex === -1) return;
    if (this.historyIndex < this.history.length - 1) {
      this.historyIndex += 1;
      this.command = this.history[this.historyIndex];
      return;
    }
    this.historyIndex = -1;
    this.command = this.draft;
  }

  private applyCompletion(): void {
    const previous = this.completionCycle;

    // Tab repetido sobre el mismo resultado: cicla la lista original.
    if (previous && previous.current === this.command) {
      const index = (previous.index + 1) % previous.candidates.length;
      this.completionCycle = {
        base: previous.base,
        candidates: previous.candidates,
        index,
        current: previous.candidates[index]
      };
      this.command = previous.candidates[index];
      return;
    }

    const candidates = complete(this.command, this.engine.state);
    if (!candidates.length) {
      this.completionCycle = null;
      return;
    }
    this.completionCycle = { base: this.command, candidates, index: 0, current: candidates[0] };
    this.command = candidates[0];
  }

  private rememberCommand(value: string): void {
    if (this.history[this.history.length - 1] === value) return;
    this.history.push(value);
  }

  // Desvío documentado de la iteración 1: `clear` y `history` viven acá porque
  // `game-engine/commands.ts` pertenece a otro worker. En la iteración 2 se
  // mueven al motor cuando se unifique el índice de comandos.
  private runCommand(value: string): void {
    const action = value.toLowerCase();
    if (action === 'clear') {
      this.engine.log.set([]);
      return;
    }
    if (action === 'history') {
      this.engine.pushLog(this.history.map((command, index) => `${index + 1}  ${command}`));
      return;
    }
    this.engine.execute(value);
  }

  private scrollToBottom(): void {
    queueMicrotask(() => {
      const element = this.scrollback?.nativeElement;
      if (element) element.scrollTop = element.scrollHeight;
    });
  }
}
