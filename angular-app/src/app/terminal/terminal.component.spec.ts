import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TerminalComponent } from './terminal.component';
import { GameEngineService } from '../game-engine/game-engine.service';
import { GameStateService } from '../game-state.service';

describe('TerminalComponent', () => {
  let fixture: ComponentFixture<TerminalComponent>;
  let engine: GameEngineService;
  let input: HTMLInputElement;
  let form: HTMLFormElement;
  let scrollback: HTMLElement;

  const scrollState = { top: 0 };
  const SCROLL_HEIGHT = 600;
  const CLIENT_HEIGHT = 200;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TerminalComponent] }).compileComponents();
    fixture = TestBed.createComponent(TerminalComponent);
    engine = TestBed.inject(GameEngineService);

    const element = fixture.nativeElement as HTMLElement;
    input = element.querySelector('.prompt-input') as HTMLInputElement;
    form = element.querySelector('.prompt') as HTMLFormElement;
    scrollback = element.querySelector('.scrollback') as HTMLElement;
    mockGeometry();

    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  function mockGeometry(): void {
    scrollState.top = 0;
    Object.defineProperty(scrollback, 'scrollHeight', { value: SCROLL_HEIGHT, configurable: true });
    Object.defineProperty(scrollback, 'clientHeight', { value: CLIENT_HEIGHT, configurable: true });
    Object.defineProperty(scrollback, 'scrollTop', {
      configurable: true,
      get: () => scrollState.top,
      set: (value: number) => {
        scrollState.top = value;
      }
    });
  }

  function type(value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  // NgModel escribe el valor en el input en un microtask.
  async function flush(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
  }

  async function press(key: string): Promise<KeyboardEvent> {
    const event = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true });
    input.dispatchEvent(event);
    fixture.detectChanges();
    await flush();
    return event;
  }

  async function submitCommand(value: string): Promise<void> {
    type(value);
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    fixture.detectChanges();
    await flush();
  }

  describe('historial', () => {
    it('recorre los comandos con ↑ y ↓ preservando el draft', async () => {
      await submitCommand('help');
      await submitCommand('status');
      type('borrador');

      await press('ArrowUp');
      expect(input.value).toBe('status');

      await press('ArrowUp');
      expect(input.value).toBe('help');

      await press('ArrowUp');
      expect(input.value).toBe('help');

      await press('ArrowDown');
      expect(input.value).toBe('status');

      await press('ArrowDown');
      expect(input.value).toBe('borrador');
    });

    it('no guarda duplicados consecutivos', async () => {
      await submitCommand('help');
      await submitCommand('help');
      await submitCommand('history');

      expect(engine.log().filter(line => line.endsWith('  help'))).toHaveLength(1);
    });

    it('no hace nada si todavía no hay historial', async () => {
      type('draft');
      await press('ArrowUp');
      expect(input.value).toBe('draft');
    });
  });

  describe('objetivo persistente', () => {
    it('muestra el objetivo inicial fuera del scrollback', () => {
      const objective = (fixture.nativeElement as HTMLElement).querySelector('.objective') as HTMLElement;

      expect(objective.textContent).toContain('1) trabajar');
      expect(objective.textContent).toContain('3) juntar 3.600 (0/3.600) → Damián Rebelde');
    });

    it('se actualiza solo y no agrega líneas al scrollback', () => {
      const stateService = TestBed.inject(GameStateService);
      const before = engine.log().length;

      stateService.setState({ ...engine.state, totalCoffee: 40 });
      fixture.detectChanges();

      const objective = (fixture.nativeElement as HTMLElement).querySelector('.objective') as HTMLElement;
      expect(objective.textContent).toContain('1) trabajar [hecho]');
      expect(objective.textContent).toContain('(40/3.600)');
      expect(engine.log().length).toBe(before);
    });
  });

  describe('sugerencias contextuales', () => {
    function suggestionCommands(): string[] {
      return Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.suggestion-command')
      ).map(element => element.textContent ?? '');
    }

    it('aparece con un prefijo y muestra el hint de Tab', () => {
      type('he');
      fixture.detectChanges();

      expect(suggestionCommands()).toContain('help');
      const hint = (fixture.nativeElement as HTMLElement).querySelector('.completion-hint') as HTMLElement;
      expect(hint.textContent).toContain('Tab completa');
    });

    it('navega la lista con las flechas cuando está abierta', async () => {
      type('ex');
      fixture.detectChanges();
      const [first, second] = suggestionCommands();

      await press('ArrowDown');
      expect(input.value).toBe(first);

      await press('ArrowDown');
      expect(input.value).toBe(second);
    });

    it('con la lista cerrada, las flechas siguen recorriendo el historial', async () => {
      await submitCommand('help');
      await submitCommand('status');
      type('zzz');

      await press('ArrowUp');
      expect(input.value).toBe('status');
    });

    it('el click rellena el input y no ejecuta el comando', async () => {
      type('he');
      fixture.detectChanges();
      const before = engine.log().length;
      const button = (fixture.nativeElement as HTMLElement).querySelector('.suggestion') as HTMLButtonElement;

      button.click();
      fixture.detectChanges();
      await flush();

      expect(input.value).toBe('help');
      expect(engine.log().length).toBe(before);
      expect(engine.log().some(line => line.startsWith('>'))).toBe(false);
    });

    it('oculta comandos que todavía no están disponibles', () => {
      type('jue');
      fixture.detectChanges();
      expect(suggestionCommands()).not.toContain('jueves');

      const stateService = TestBed.inject(GameStateService);
      stateService.setState({ ...engine.state, thursdayModeUnlocked: true });
      fixture.detectChanges();
      expect(suggestionCommands()).toContain('jueves');
    });
  });

  describe('Enter vacío', () => {
    it('sugiere help sin ejecutar ningún comando', async () => {
      await submitCommand('   ');

      const lines = engine.log();
      expect(lines[lines.length - 1]).toContain('help');
      expect(lines.some(line => line.startsWith('>'))).toBe(false);
    });
  });

  describe('autocompletado', () => {
    it('completa con Tab y evita el submit', async () => {
      type('he');
      const event = await press('Tab');

      expect(event.defaultPrevented).toBe(true);
      expect(input.value).toBe('help');
      expect(engine.log().some(line => line.startsWith('>'))).toBe(false);
    });

    it('cicla candidatos con Tab repetido', async () => {
      type('explore');
      await press('Tab');
      const first = input.value;
      await press('Tab');
      const second = input.value;

      expect(first.startsWith('explore ')).toBe(true);
      expect(second.startsWith('explore ')).toBe(true);
      expect(second).not.toBe(first);
    });

    it('no toca el input si no hay candidato', async () => {
      type('zzz');
      await press('Tab');
      expect(input.value).toBe('zzz');
    });
  });

  describe('comandos locales', () => {
    it('clear vacía el log', async () => {
      await submitCommand('clear');
      expect(engine.log()).toEqual([]);
    });

    it('history imprime el historial numerado sin listarse a sí mismo', async () => {
      await submitCommand('help');
      await submitCommand('history');

      const lines = engine.log();
      expect(lines[lines.length - 1]).toBe('1  help');
      expect(lines).not.toContain('2  history');
    });
  });

  describe('autoscroll condicional', () => {
    it('no arrastra el scroll si el jugador está leyendo arriba', async () => {
      await Promise.resolve();
      scrollState.top = 0;
      scrollback.dispatchEvent(new Event('scroll'));

      engine.pushLog(['🎬 Acto 2: La Cultura del Café']);
      fixture.detectChanges();
      await Promise.resolve();

      expect(scrollState.top).toBe(0);
    });

    it('sigue al fondo si el jugador ya estaba abajo', async () => {
      await Promise.resolve();
      scrollState.top = SCROLL_HEIGHT - CLIENT_HEIGHT;
      scrollback.dispatchEvent(new Event('scroll'));

      engine.pushLog(['🎬 Acto 2: La Cultura del Café']);
      fixture.detectChanges();
      await Promise.resolve();

      expect(scrollState.top).toBe(SCROLL_HEIGHT);
    });
  });

  describe('HUD', () => {
    it('muestra el CPS efectivo con su multiplicador', () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({ ...engine.state, cps: 120, fridayUnlocked: true });
      fixture.detectChanges();

      const bar = (fixture.nativeElement as HTMLElement).querySelector('.status-bar') as HTMLElement;
      expect(bar.textContent).toContain('CPS: 360 (×3)');
      expect(bar.textContent).toContain('Café');
      expect(bar.textContent).toContain('Acto');
    });

    it('muestra la vida actual y máxima y la actualiza sola', () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({ ...engine.state, playerHealth: 42 });
      fixture.detectChanges();

      const bar = (fixture.nativeElement as HTMLElement).querySelector('.status-bar') as HTMLElement;
      expect(bar.textContent).toContain('❤️ Vida: 42/100');

      stateService.setState({ ...engine.state, playerHealth: 73 });
      fixture.detectChanges();
      expect(bar.textContent).toContain('❤️ Vida: 73/100');
    });

    it('no redondea a cero los multiplicadores de maldición', () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({
        ...engine.state,
        cps: 120,
        thursdayModeUnlocked: true,
        activeThursdayEvents: [{ name: 'Reunión Improvisada', type: 'curse', duration: 120, factor: 0.5 }]
      });
      fixture.detectChanges();

      const bar = (fixture.nativeElement as HTMLElement).querySelector('.status-bar') as HTMLElement;
      expect(bar.textContent).toContain('CPS: 60 (×0,5)');
    });
  });
});
