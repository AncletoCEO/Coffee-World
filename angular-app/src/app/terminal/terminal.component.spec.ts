import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TerminalComponent } from './terminal.component';
import { GameEngineService } from '../game-engine/game-engine.service';
import { GameStateService } from '../game-state.service';
import { createInitialState, serializeState } from '../game-engine/game-engine';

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
    globalThis.localStorage?.clear();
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
    it('muestra el objetivo inicial del copy deck fuera del scrollback', () => {
      const objective = (fixture.nativeElement as HTMLElement).querySelector('.objective') as HTMLElement;

      expect(objective.textContent).toContain('1/5 Trabajar (0/1)');
      expect(engine.log().some(line => line.includes('🥅'))).toBe(false);
    });

    it('se actualiza solo, no agrega líneas al scrollback y no se anuncia en aria-live', () => {
      const stateService = TestBed.inject(GameStateService);
      const before = engine.log().length;

      const state = engine.state;
      stateService.setState({
        ...state,
        upgrades: {
          ...state.upgrades,
          upgrade1: { ...state.upgrades['upgrade1'], owned: 1 }
        },
        lastWorkTime: 1,
        totalCoffee: 40
      });
      fixture.detectChanges();

      const element = fixture.nativeElement as HTMLElement;
      const objective = element.querySelector('.objective') as HTMLElement;
      expect(objective.textContent).toContain('3/5 Juntar 3.000 de café total');
      expect(objective.textContent).toContain('(40/3.000)');
      expect(engine.log().length).toBe(before);
      expect(objective.getAttribute('aria-live')).toBe('off');
      expect(element.querySelector('.scrollback')?.getAttribute('aria-live')).toBe('off');
      expect(element.querySelector('.visually-hidden')?.getAttribute('aria-live')).toBe('polite');
    });

    it('dentro de la mazmorra pasa a derrotar al jefe (O5)', () => {
      const state = engine.state;
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({
        ...state,
        upgrades: {
          ...state.upgrades,
          upgrade1: { ...state.upgrades['upgrade1'], owned: 1 }
        },
        totalCoffee: 3000,
        lastWorkTime: 1,
        inDungeon: true
      });
      fixture.detectChanges();

      const objective = (fixture.nativeElement as HTMLElement).querySelector('.objective') as HTMLElement;
      expect(objective.textContent).toContain('5/5 Derrotar a Damián');
      expect(objective.textContent).not.toContain('4) Explorar la Sala de Reuniones →');
    });
  });

  describe('sugerencias contextuales', () => {
    function suggestionTexts(): string[] {
      return Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.suggestion')
      ).map(element => element.textContent ?? '');
    }

    it('aparece con un prefijo, usa la etiqueta en español y muestra el hint', () => {
      type('ay');
      fixture.detectChanges();

      const texts = suggestionTexts().join(' ');
      expect(texts).toContain('ayuda');
      expect(texts).not.toContain('help');
      const hint = (fixture.nativeElement as HTMLElement).querySelector('.completion-hint') as HTMLElement;
      expect(hint.textContent).toContain('Tab completa');
    });

    it('muestra el hint de Tab también en reposo', () => {
      const hint = (fixture.nativeElement as HTMLElement).querySelector('.completion-hint') as HTMLElement;
      expect(hint.textContent).toBe('Tab completa');
    });

    it('en mobile (<=639px) cambia el hint a "Tocá para completar"', () => {
      const component = fixture.componentInstance as unknown as {
        isCompact: { set(value: boolean): void };
      };
      component.isCompact.set(true);
      fixture.detectChanges();

      const hint = (fixture.nativeElement as HTMLElement).querySelector('.completion-hint') as HTMLElement;
      expect(hint.textContent).toBe('Tocá para completar');
    });

    it('navega la lista con las flechas cuando está abierta', async () => {
      type('c');
      fixture.detectChanges();

      await press('ArrowDown');
      const first = input.value;
      await press('ArrowDown');
      const second = input.value;

      expect(first).not.toBe('c');
      expect(second).not.toBe(first);
    });

    it('con la lista cerrada, las flechas siguen recorriendo el historial', async () => {
      await submitCommand('help');
      await submitCommand('status');
      type('zzz');

      await press('ArrowUp');
      expect(input.value).toBe('status');
    });

    it('el click rellena el input y no ejecuta el comando', async () => {
      type('ay');
      fixture.detectChanges();
      const before = engine.log().length;
      const button = (fixture.nativeElement as HTMLElement).querySelector('.suggestion') as HTMLButtonElement;

      button.click();
      fixture.detectChanges();
      await flush();

      expect(input.value).toBe('ayuda');
      expect(engine.log().length).toBe(before);
      expect(engine.log().some(line => line.startsWith('>'))).toBe(false);
    });

    it('no ofrece comandos bloqueados ni variantes del mismo comando', () => {
      type('jue');
      fixture.detectChanges();
      expect(suggestionTexts()).toHaveLength(0);

      type('ex');
      fixture.detectChanges();
      const texts = suggestionTexts().join(' ');
      expect(texts).toContain('explorar');
      expect(texts).not.toContain('explore');
    });

    it('al desbloquear el jueves aparece la sugerencia', () => {
      type('jue');
      fixture.detectChanges();
      expect(suggestionTexts()).toHaveLength(0);

      const stateService = TestBed.inject(GameStateService);
      stateService.setState({ ...engine.state, thursdayModeUnlocked: true });
      fixture.detectChanges();
      expect(suggestionTexts().join(' ')).toContain('jueves');
    });
    it('O16: en mobile un toque en la sugerencia ejecuta el comando', async () => {
      const component = fixture.componentInstance as unknown as {
        isCompact: { set(value: boolean): void };
      };
      component.isCompact.set(true);
      type('ay');
      fixture.detectChanges();
      const before = engine.log().length;
      const button = (fixture.nativeElement as HTMLElement).querySelector('.suggestion') as HTMLButtonElement;

      button.click();
      fixture.detectChanges();
      await flush();

      expect(input.value).toBe('');
      expect(engine.log().length).toBeGreaterThan(before);
      expect(engine.log().some(line => line === '> ayuda')).toBe(true);
    });
  });

  describe('guía de inactividad (O16)', () => {
    it('después de 60 minutos sin actividad recuerda el próximo paso una sola vez', () => {
      const component = fixture.componentInstance as unknown as {
        lastActivityAt: number;
        maybeGuideIdle(now?: number): void;
      };
      const now = Date.now();
      component.lastActivityAt = now - 61 * 60 * 1000;
      component.maybeGuideIdle(now);
      fixture.detectChanges();

      const guideLines = engine.log().filter(line => line.includes('Hace un rato que no jugás'));
      expect(guideLines).toHaveLength(1);
      expect(guideLines[0]).toContain('Próximo paso:');
      expect(guideLines[0]).toContain('ayuda');

      component.maybeGuideIdle(now + 1000);
      fixture.detectChanges();
      expect(engine.log().filter(line => line.includes('Hace un rato que no jugás'))).toHaveLength(1);
    });

    it('no aparece antes de la hora y se reinicia al interactuar', async () => {
      const component = fixture.componentInstance as unknown as {
        lastActivityAt: number;
        maybeGuideIdle(now?: number): void;
      };
      const now = Date.now();
      component.lastActivityAt = now - 30 * 60 * 1000;
      component.maybeGuideIdle(now);
      expect(engine.log().some(line => line.includes('Hace un rato que no jugás'))).toBe(false);

      await submitCommand('estado');
      component.lastActivityAt = Date.now() - 61 * 60 * 1000;
      component.maybeGuideIdle(Date.now());
      expect(engine.log().filter(line => line.includes('Hace un rato que no jugás'))).toHaveLength(1);
    });
  });

  describe('Enter vacío', () => {
    it('arranca con work y sugiere ayuda sin ejecutar ningún comando', async () => {
      await submitCommand('   ');

      const lines = engine.log();
      expect(lines[lines.length - 1]).toContain('work');
      expect(lines[lines.length - 1]).toContain('ayuda');
      expect(lines.some(line => line.startsWith('>'))).toBe(false);
    });
  });

  describe('autocompletado', () => {
    it('completa con Tab solo con sugerencias válidas del estado', async () => {
      type('ay');
      const event = await press('Tab');

      expect(event.defaultPrevented).toBe(true);
      expect(input.value).toBe('ayuda');
      expect(engine.log().some(line => line.startsWith('>'))).toBe(false);
    });

    it('tras completar con Tab, el siguiente Tab sale del input', async () => {
      type('c');
      const firstTab = await press('Tab');
      expect(firstTab.defaultPrevented).toBe(true);
      const completed = input.value;
      expect(completed).not.toBe('c');

      const secondTab = await press('Tab');
      expect(secondTab.defaultPrevented).toBe(false);
      expect(input.value).toBe(completed);
    });

    it('no toca el input si no hay candidato', async () => {
      type('zzz');
      await press('Tab');
      expect(input.value).toBe('zzz');
    });

    it('no completa comandos bloqueados', async () => {
      type('jue');
      await press('Tab');
      expect(input.value).toBe('jue');
    });
  });

  describe('comandos locales', () => {
    it('M2: clear vacía el scrollback y deja una confirmación visible', async () => {
      await submitCommand('clear');
      expect(engine.log()).toEqual([
        '🧹 Pantalla limpia. Limpiar no borra ni guarda la partida; el autoguardado sigue.'
      ]);
      const live = (fixture.nativeElement as HTMLElement).querySelector('.visually-hidden[aria-live="polite"]') as HTMLElement;
      expect(live.textContent).toContain('Pantalla limpia');
      expect(live.textContent).toContain('autoguardado sigue');
    });

    it('history imprime el historial numerado sin listarse a sí mismo', async () => {
      await submitCommand('help');
      await submitCommand('history');

      const lines = engine.log();
      expect(lines[lines.length - 1]).toBe('1  help');
      expect(lines).not.toContain('2  history');
    });
  });

  describe('a11y y mobile', () => {
    it('muestra el CPS exacto con donación (8,75)', () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({ ...engine.state, cps: 7, donateEndTime: Date.now() + 60000 });
      fixture.detectChanges();

      const bar = (fixture.nativeElement as HTMLElement).querySelector('.status-bar') as HTMLElement;
      expect(bar.textContent).toContain('CPS: 8,75 (×1,25)');
    });

    it('muestra toast y flash de CPS al cruzar un hito', () => {
      engine.milestone.set('🎁 Hito 100: +1 CPS.');
      fixture.detectChanges();

      const element = fixture.nativeElement as HTMLElement;
      const toast = element.querySelector('.milestone-toast') as HTMLElement;
      expect(toast.textContent).toContain('Hito 100');
      expect(toast.getAttribute('aria-hidden')).toBe('true');
      expect(element.querySelector('.hud-line.cps-flash')).not.toBeNull();
    });

    it('el HUD muestra la donación activa', () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({ ...engine.state, cps: 20, donateEndTime: Date.now() + 60000 });
      fixture.detectChanges();

      const text = (fixture.nativeElement as HTMLElement).querySelector('.status-bar')?.textContent ?? '';
      expect(text).toContain('Donación activa: +25% CPS');
    });

    it('el HUD muestra el post-game al derrotar a los 6 jefes', () => {
      const stateService = TestBed.inject(GameStateService);
      const state = engine.state;
      stateService.setState({ ...state, defeatedBosses: state.bosses.map(boss => boss.name) });
      fixture.detectChanges();

      const text = (fixture.nativeElement as HTMLElement).querySelector('.status-bar')?.textContent ?? '';
      expect(text).toContain('Post-game · Nivel 0 de Finde (0 Jueves exitosos)');
      expect(text).not.toContain('Campaña completa');
    });

    it('el HUD capea la visualización del nivel de Finde en 5', () => {
      const stateService = TestBed.inject(GameStateService);
      const state = engine.state;
      stateService.setState({
        ...state,
        defeatedBosses: state.bosses.map(boss => boss.name),
        fridayLevel: 6
      });
      fixture.detectChanges();

      const text = (fixture.nativeElement as HTMLElement).querySelector('.status-bar')?.textContent ?? '';
      expect(text).toContain('Post-game · Nivel máximo (5) · Finde de exhibición');
      expect(text).not.toContain('Nivel 6');
    });

    it('el HUD mobile muestra "❤️ Vida: x/y"', () => {
      const component = fixture.componentInstance as unknown as {
        isCompact: { set(value: boolean): void };
      };
      component.isCompact.set(true);
      fixture.detectChanges();

      const text = (fixture.nativeElement as HTMLElement).querySelector('.status-bar')?.textContent ?? '';
      expect(text).toContain('❤️ Vida:');
    });

    it('en mobile usa el placeholder corto completo', () => {
      const component = fixture.componentInstance as unknown as {
        isCompact: { set(value: boolean): void };
      };
      component.isCompact.set(true);
      fixture.detectChanges();

      expect(input.placeholder).toBe('escribí un comando');
    });

    it('la región viva no repite el eco ">" del comando', async () => {
      await submitCommand('status');
      const live = (fixture.nativeElement as HTMLElement).querySelector('.visually-hidden') as HTMLElement;
      expect(live.textContent?.startsWith('>')).toBe(false);
      expect((live.textContent ?? '').length).toBeGreaterThan(0);
    });

    it('tras trabajar el indicador pasa a ⏳ de inmediato', async () => {
      await submitCommand('work');
      const hint = (fixture.nativeElement as HTMLElement).querySelector('.cooldown-hint') as HTMLElement;
      expect(hint.textContent).toContain('⏳ Podés trabajar en');
    });

    it('Tab no atrapa el foco cuando no hay sugerencias', async () => {
      type('zzz');
      const event = await press('Tab');
      expect(event.defaultPrevented).toBe(false);
    });

    it('Shift+Tab no se previene', async () => {
      type('c');
      fixture.detectChanges();
      const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true, bubbles: true });
      input.dispatchEvent(event);
      fixture.detectChanges();
      expect(event.defaultPrevented).toBe(false);
    });

    it('expone semántica de combobox y nombres accesibles', () => {
      expect(input.getAttribute('role')).toBe('combobox');
      expect(input.getAttribute('aria-autocomplete')).toBe('list');
      expect(input.getAttribute('aria-controls')).toBeNull();
      expect(input.getAttribute('aria-label')).toBe('Comando de terminal');
      expect((form.querySelector('button[type=submit]') as HTMLButtonElement).getAttribute('aria-label')).toBe('Enviar comando');

      type('c');
      fixture.detectChanges();
      expect(input.getAttribute('aria-expanded')).toBe('true');
      expect(input.getAttribute('aria-activedescendant')).toBe('command-suggestion-0');
      const listbox = (fixture.nativeElement as HTMLElement).querySelector('#command-suggestions');
      expect(listbox?.getAttribute('role')).toBe('listbox');
      const option = listbox?.querySelector('[role="option"]') as HTMLElement | null;
      expect(option?.id).toBe('command-suggestion-0');
      expect(option?.getAttribute('aria-selected')).toBe('true');
    });

    it('sigue anunciando después de limpiar el scrollback', async () => {
      await submitCommand('clear');
      await submitCommand('status');
      const live = (fixture.nativeElement as HTMLElement).querySelector('.visually-hidden[aria-live="polite"]') as HTMLElement;
      expect(live.textContent ?? '').not.toBe('');
      expect(live.textContent?.startsWith('>')).toBe(false);
    });

    it('Escape cierra la lista y resetea aria-expanded', () => {
      type('c');
      fixture.detectChanges();
      expect(input.getAttribute('aria-expanded')).toBe('true');

      const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, bubbles: true });
      input.dispatchEvent(event);
      fixture.detectChanges();

      expect(input.getAttribute('aria-expanded')).toBe('false');
      expect((fixture.nativeElement as HTMLElement).querySelector('.suggestions')).toBeNull();
    });

    it('M4: agrupa el conteo de sugerencias y lo anuncia tras una pausa de tipeo', async () => {
      const live = () => (
        (fixture.nativeElement as HTMLElement).querySelector('.visually-hidden[aria-live="polite"]') as HTMLElement
      ).textContent ?? '';
      const settle = () => new Promise(resolve => setTimeout(resolve, 450));

      type('a');
      type('ay');
      await settle();
      expect(live()).toContain('1 sugerencia');

      type('c');
      await settle();
      expect(live()).toContain('sugerencias');
    });

    it('anuncia el objetivo y la vida baja, no el café/CPS volátil', () => {
      const element = fixture.nativeElement as HTMLElement;
      const texts = Array.from(element.querySelectorAll('.visually-hidden[aria-live="polite"]'))
        .map(node => node.textContent ?? '');
      expect(texts.some(text => text.includes('🥅'))).toBe(true);
      expect(texts.some(text => text.includes('Café:'))).toBe(false);
      expect(element.querySelector('.status-bar')?.getAttribute('aria-live')).toBe('off');
      expect(element.querySelector('.objective')?.getAttribute('aria-live')).toBe('off');
    });

    it('muestra el indicador de pelea solo con enemigo activo (CD-07/08)', () => {
      const stateService = TestBed.inject(GameStateService);
      const monster = { name: 'Actitud Tóxica', health: 10, maxHealth: 10, reward: 0, x: 1, y: 1 };
      const hintText = () =>
        ((fixture.nativeElement as HTMLElement).querySelector('.cooldown-hint') as HTMLElement).textContent ?? '';

      stateService.setState({ ...engine.state, inDungeon: true, currentMonster: null, currentBoss: null });
      fixture.detectChanges();
      expect(hintText()).not.toContain('Pelea');

      stateService.setState({ ...engine.state, inDungeon: true, currentMonster: monster, currentBoss: null, lastFightTime: 0 });
      fixture.detectChanges();
      expect(hintText()).toContain('✅ Pelear listo');

      stateService.setState({ ...engine.state, inDungeon: true, currentMonster: monster, currentBoss: null, lastFightTime: Date.now() - 200 });
      fixture.detectChanges();
      expect(hintText()).toContain('⏳ Pelea en');
    });

    it('muestra indicadores de cooldown junto al prompt', () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({ ...engine.state, lastWorkTime: 0 });
      fixture.detectChanges();
      let hint = (fixture.nativeElement as HTMLElement).querySelector('.cooldown-hint') as HTMLElement;
      expect(hint.textContent).toContain('✅ Trabajo listo');

      stateService.setState({ ...engine.state, lastWorkTime: Date.now() - 1000 });
      fixture.detectChanges();
      hint = (fixture.nativeElement as HTMLElement).querySelector('.cooldown-hint') as HTMLElement;
      expect(hint.textContent).toContain('⏳ Podés trabajar en');
    });

    it('solo muestra el indicador de pelea si hay enemigo activo', () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({
        ...engine.state,
        inDungeon: true,
        currentMonster: null,
        currentBoss: null
      });
      fixture.detectChanges();
      let hint = (fixture.nativeElement as HTMLElement).querySelector('.cooldown-hint') as HTMLElement;
      expect(hint.textContent).not.toContain('Pelea');

      stateService.setState({
        ...engine.state,
        inDungeon: true,
        currentBoss: null,
        currentMonster: { name: 'Actitud Tóxica', health: 100, reward: 20, x: 1, y: 2, maxHealth: 100 }
      });
      fixture.detectChanges();
      hint = (fixture.nativeElement as HTMLElement).querySelector('.cooldown-hint') as HTMLElement;
      expect(hint.textContent).toContain('Pelea');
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

    it('durante el Finde reemplaza la línea del Jueves por el temporizador (desktop)', () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({
        ...engine.state,
        thursdayModeUnlocked: true,
        fridayUnlocked: true,
        fridayLevel: 1,
        thursdayTime: 36000,
        buenFindePoints: 350,
        fridayEndTime: Date.now() + 90_000
      });
      fixture.detectChanges();

      const text = ((fixture.nativeElement as HTMLElement).querySelector('.status-bar') as HTMLElement).textContent ?? '';
      expect(text).toContain('🍹 BUEN FINDE · CPS ×3 · quedan ');
      expect(text).toMatch(/🍹 BUEN FINDE · CPS ×3 · quedan \d{2}:\d{2}/);
      expect(text).not.toContain('⏰ Jueves');
      expect(text).not.toContain('Puntos:');
    });

    it('durante el Finde usa el temporizador corto en mobile', () => {
      const component = fixture.componentInstance as unknown as {
        isCompact: { set(value: boolean): void };
      };
      component.isCompact.set(true);
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({
        ...engine.state,
        thursdayModeUnlocked: true,
        fridayUnlocked: true,
        fridayLevel: 1,
        thursdayTime: 36000,
        buenFindePoints: 350,
        fridayEndTime: Date.now() + 90_000
      });
      fixture.detectChanges();

      const text = ((fixture.nativeElement as HTMLElement).querySelector('.status-bar') as HTMLElement).textContent ?? '';
      expect(text).toMatch(/🍹 Finde ×3 · \d{2}:\d{2}/);
      expect(text).not.toContain('Jueves');
      expect(text).not.toContain('BUEN FINDE');
    });

    it('O15: el HUD compacto del Jueves muestra la unidad de puntos', () => {
      const component = fixture.componentInstance as unknown as {
        isCompact: { set(value: boolean): void };
      };
      component.isCompact.set(true);
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({
        ...engine.state,
        thursdayModeUnlocked: true,
        thursdayTime: 32400,
        buenFindePoints: 250
      });
      fixture.detectChanges();

      const text = ((fixture.nativeElement as HTMLElement).querySelector('.status-bar') as HTMLElement).textContent ?? '';
      expect(text).toContain('250/1000 pts');
    });

    it('al terminar el Finde vuelve al reloj y puntos del Jueves', () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({
        ...engine.state,
        thursdayModeUnlocked: true,
        fridayUnlocked: false,
        fridayLevel: 1,
        thursdayTime: 32400,
        buenFindePoints: 0
      });
      fixture.detectChanges();

      const text = ((fixture.nativeElement as HTMLElement).querySelector('.status-bar') as HTMLElement).textContent ?? '';
      expect(text).toContain('⏰ Jueves 09:00 · Puntos: 0/1800');
      expect(text).not.toContain('🍹');
    });

    it('en mobile vuelve al reloj corto del Jueves al terminar el Finde', () => {
      const component = fixture.componentInstance as unknown as {
        isCompact: { set(value: boolean): void };
      };
      component.isCompact.set(true);
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({
        ...engine.state,
        thursdayModeUnlocked: true,
        fridayUnlocked: false,
        fridayLevel: 1,
        thursdayTime: 32400,
        buenFindePoints: 0
      });
      fixture.detectChanges();

      const text = ((fixture.nativeElement as HTMLElement).querySelector('.status-bar') as HTMLElement).textContent ?? '';
      expect(text).toContain('⏰ 09:00 · 0/1800');
      expect(text).not.toContain('🍹');
    });

    it('usa el mismo predicado que el panel cuando el Finde ya expiró pero el tick no lo cerró', () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({
        ...engine.state,
        thursdayModeUnlocked: true,
        fridayUnlocked: true,
        fridayLevel: 1,
        thursdayTime: 32400,
        buenFindePoints: 0,
        fridayEndTime: Date.now() - 1
      });
      fixture.detectChanges();

      const text = ((fixture.nativeElement as HTMLElement).querySelector('.status-bar') as HTMLElement).textContent ?? '';
      expect(text).toContain('⏰ Jueves 09:00 · Puntos: 0/1800');
      expect(text).not.toContain('🍹');
    });
  });

  describe('accesibilidad de salidas multilínea (B1)', () => {
    function politeTexts(): string[] {
      return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.visually-hidden[aria-live="polite"]'))
        .map(node => node.textContent ?? '');
    }

    it('anuncia el panel completo del Jueves, no solo la última línea', async () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({ ...engine.state, thursdayModeUnlocked: true, thursdayTime: 36000 });
      fixture.detectChanges();
      // B4: el HUD del Jueves ocupa esta vuelta; el comando se anuncia después.
      await Promise.resolve();

      await submitCommand('jueves');

      const announced = politeTexts().join('\n');
      expect(announced).toContain('⏰ FELIZ JUEVES —');
      expect(announced).toContain('Buen Finde:');
      expect(announced).toContain('Eventos activos:');
      expect(announced).toContain('Ninguno. Aprovechá para producir.');
      expect(announced).toContain('Próximo hito:');
      expect(announced).not.toContain('> jueves');
    });

    it('anuncia los créditos completos', async () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({
        ...engine.state,
        totalCoffee: 100000,
        defeatedBosses: ['a', 'b', 'c', 'd', 'e', 'f']
      });
      fixture.detectChanges();

      await submitCommand('credits');

      const announced = politeTexts().join('\n');
      expect(announced).toContain("🏆 ANCLETO'S COFFEE WORLD");
      expect(announced).toContain('El café es un viaje sin fin. Nos vemos el jueves.');
    });
  });

  describe('anuncio del HUD del Jueves (B2)', () => {
    function thursdayAnnouncement(): string {
      const texts = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.visually-hidden[aria-live="polite"]')
      ).map(node => node.textContent ?? '');
      return texts.find(text => text.includes('Jueves · Puntos:') || text.includes('Buen Finde · CPS ×3 · Nivel')) ?? '';
    }

    it('solo anuncia cambios significativos y no el countdown del reloj', async () => {
      const flushTask = () => new Promise(resolve => setTimeout(resolve, 0));
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({
        ...engine.state,
        thursdayModeUnlocked: true,
        thursdayTime: 32400,
        buenFindePoints: 0,
        favorOficina: 5,
        fridayLevel: 0
      });
      fixture.detectChanges();

      const initial = thursdayAnnouncement();
      expect(initial).toContain('Jueves · Puntos: 0/1000');
      expect(initial).toContain('Nivel 0');
      expect(initial).toContain('Favor de Oficina: 5/200');
      expect(initial).not.toContain('09:00');

      // Solo avanza el reloj: el anuncio no cambia ni se repite.
      stateService.setState({ ...engine.state, thursdayTime: 36000 });
      fixture.detectChanges();
      await flushTask();
      expect(thursdayAnnouncement()).toBe(initial);

      // Cambian los puntos: se anuncia.
      stateService.setState({ ...engine.state, buenFindePoints: 250 });
      fixture.detectChanges();
      await flushTask();
      expect(thursdayAnnouncement()).toContain('Jueves · Puntos: 250/1000');
      expect(thursdayAnnouncement()).not.toBe(initial);

      // Cambia el FO: se anuncia.
      stateService.setState({ ...engine.state, favorOficina: 20 });
      fixture.detectChanges();
      await flushTask();
      expect(thursdayAnnouncement()).toContain('Favor de Oficina: 20/200');

      // Cambia el nivel (y con él el umbral): se anuncia.
      stateService.setState({ ...engine.state, fridayLevel: 1 });
      fixture.detectChanges();
      await flushTask();
      expect(thursdayAnnouncement()).toContain('Nivel 1');
      expect(thursdayAnnouncement()).toContain('Jueves · Puntos: 250/1800');
    });

    it('durante el Finde anuncia el estado sin el countdown', () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({
        ...engine.state,
        thursdayModeUnlocked: true,
        fridayUnlocked: true,
        fridayLevel: 2,
        favorOficina: 30,
        fridayEndTime: Date.now() + 90_000
      });
      fixture.detectChanges();

      const text = thursdayAnnouncement();
      expect(text).toContain('Buen Finde · CPS ×3 · Nivel 2 de Finde (2 Jueves exitosos)');
      expect(text).toContain('Favor de Oficina: 30/200');
      expect(text).not.toMatch(/\d{2}:\d{2}/);
    });

    it('anuncia el nivel de Finde topeado en 5', () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({
        ...engine.state,
        thursdayModeUnlocked: true,
        thursdayTime: 36000,
        fridayLevel: 6
      });
      fixture.detectChanges();

      const text = thursdayAnnouncement();
      expect(text).toContain('Nivel máximo (5) · Finde de exhibición');
      expect(text).not.toContain('Nivel 6');
    });

    it('no anuncia nada mientras el Jueves está bloqueado', () => {
      const stateService = TestBed.inject(GameStateService);
      stateService.setState({ ...engine.state, thursdayModeUnlocked: false, thursdayTime: 0 });
      fixture.detectChanges();

      expect(thursdayAnnouncement()).toBe('');
    });
  });
});

describe('TerminalComponent — O11 límite de entrada y O27 importar', () => {
  it('recorta un pegado gigante normal y muestra aviso', async () => {
    globalThis.localStorage?.clear();
    await TestBed.configureTestingModule({ imports: [TerminalComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TerminalComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      onCommandChange(value: string): void;
      command(): string;
    };
    component.onCommandChange('a'.repeat(500_000));
    fixture.detectChanges();

    expect(component.command().length).toBe(2000);
    const notice = (fixture.nativeElement as HTMLElement).querySelector('.input-limit-notice');
    expect(notice?.textContent).toContain('2000');
    fixture.destroy();
    globalThis.localStorage?.clear();
  });

  it('hace round-trip exportar→importar con un save real de más de 2.000 chars', async () => {
    globalThis.localStorage?.clear();
    await TestBed.configureTestingModule({ imports: [TerminalComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TerminalComponent);
    fixture.detectChanges();
    const engine = TestBed.inject(GameEngineService);
    const stateService = TestBed.inject(GameStateService);

    stateService.setState({ ...engine.state, coffee: 4321, totalCoffee: 4321 });
    const exported = engine.execute('exportar');
    const json = exported[0];
    expect(json.length).toBeGreaterThan(2000);

    stateService.setState({ ...engine.state, coffee: 0, totalCoffee: 0 });
    const component = fixture.componentInstance as unknown as {
      onCommandChange(value: string): void;
      command(): string;
    };
    component.onCommandChange(`importar ${json}`);
    fixture.detectChanges();
    // El cap de 2.000 no aplica al JSON de importación.
    expect(component.command().length).toBeGreaterThan(2000);

    const form = (fixture.nativeElement as HTMLElement).querySelector('.prompt') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    fixture.detectChanges();

    expect(engine.state.coffee).toBe(4321);
    fixture.destroy();
    globalThis.localStorage?.clear();
  });
});

describe('TerminalComponent — a11y fase 2', () => {
  const MARKERS = /[\u200B\u200C]/g;
  let fixture: ComponentFixture<TerminalComponent>;
  let engine: GameEngineService;

  beforeEach(async () => {
    globalThis.localStorage?.clear();
    await TestBed.configureTestingModule({ imports: [TerminalComponent] }).compileComponents();
    fixture = TestBed.createComponent(TerminalComponent);
    engine = TestBed.inject(GameEngineService);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    globalThis.localStorage?.clear();
  });

  function politeTexts(): string[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.visually-hidden[aria-live="polite"]')
    ).map(node => node.textContent ?? '');
  }

  function mainText(): string {
    return politeTexts()[0] ?? '';
  }

  async function typeAndSubmit(value: string): Promise<void> {
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector('.prompt-input') as HTMLInputElement;
    const form = element.querySelector('.prompt') as HTMLFormElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    fixture.detectChanges();
    await Promise.resolve();
    await Promise.resolve();
  }

  async function mountWithSavedGame(configure: (state: ReturnType<typeof createInitialState>) => void): Promise<void> {
    globalThis.localStorage?.clear();
    const saved = createInitialState();
    configure(saved);
    globalThis.localStorage?.setItem('coffee-world-state', serializeState(saved));
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({ imports: [TerminalComponent] }).compileComponents();
    fixture = TestBed.createComponent(TerminalComponent);
    engine = TestBed.inject(GameEngineService);
    fixture.detectChanges();
  }

  it('A1: anuncia un resumen breve de partida recargada una sola vez al montar', async () => {
    await mountWithSavedGame(state => {
      state.coffee = 1234;
      state.cps = 10;
      state.totalCoffee = 4000;
      state.defeatedBosses = ['Damián Rebelde'];
      state.lastSeen = Date.now();
    });

    const announced = mainText();
    expect(announced).toContain('Partida recargada');
    expect(announced).not.toContain('Café: 1234');
    expect(announced).not.toContain('Autoguardado recargado');
    expect(announced.split('Partida recargada').length - 1).toBe(1);

    fixture.detectChanges();
    expect(mainText().split('Partida recargada').length - 1).toBe(1);
  });

  it('A1: anuncia offline e hitos iniciales en fragmentos cortos', async () => {
    await mountWithSavedGame(state => {
      state.cps = 10;
      state.totalCoffee = 1200;
      state.cpsMilestones = 0;
      state.lastSeen = Date.now() - 2 * 60 * 60 * 1000;
    });

    const announced = mainText();
    expect(announced).toContain('Volviste');
    expect(announced).toContain('Hitos iniciales');
    expect(announced).not.toContain('CPS offline');
    expect(announced.split('\n').length).toBeLessThanOrEqual(3);
  });

  it('M1: reanuncia cuando el mismo mensaje se repite', async () => {
    engine.pushLog(['✅ Mismo mensaje.']);
    fixture.detectChanges();
    const first = mainText();
    await Promise.resolve();

    engine.pushLog(['✅ Mismo mensaje.']);
    fixture.detectChanges();
    const second = mainText();

    expect(second).not.toBe(first);
    expect(second.replace(MARKERS, '')).toBe(first.replace(MARKERS, ''));
  });

  it('M3: anuncia cuando el trabajo vuelve a estar disponible', () => {
    const stateService = TestBed.inject(GameStateService);
    const component = fixture.componentInstance as unknown as {
      refreshCooldownAnnouncements(): void;
    };

    stateService.setState({ ...engine.state, lastWorkTime: Date.now() - 1000 });
    component.refreshCooldownAnnouncements();
    stateService.setState({ ...engine.state, lastWorkTime: Date.now() - 6000 });
    component.refreshCooldownAnnouncements();
    fixture.detectChanges();

    expect(mainText()).toContain('Trabajo listo');
  });

  it('M3: en 5 s de combate anuncia "Pelear listo" una sola vez', () => {
    const stateService = TestBed.inject(GameStateService);
    const component = fixture.componentInstance as unknown as {
      announcer: { announceMain(text: string): void };
      refreshCooldownAnnouncements(): void;
    };
    const calls: string[] = [];
    const original = component.announcer.announceMain.bind(component.announcer);
    component.announcer.announceMain = (text: string) => {
      calls.push(text);
      original(text);
    };

    const monster = { name: 'Actitud Tóxica', health: 100, maxHealth: 100, reward: 0, x: 1, y: 2 };
    stateService.setState({
      ...engine.state,
      inDungeon: true,
      currentDungeonKey: 'sala',
      currentMonster: monster,
      currentBoss: null,
      lastFightTime: Date.now()
    });
    component.refreshCooldownAnnouncements();

    for (let i = 0; i < 5; i += 1) {
      // Ataca (vuelve a no-listo) y espera 1,5 s: antes se reanunciaba cada ciclo.
      stateService.setState({ ...engine.state, lastFightTime: Date.now() });
      component.refreshCooldownAnnouncements();
      stateService.setState({ ...engine.state, lastFightTime: Date.now() - 1500 });
      component.refreshCooldownAnnouncements();
    }

    expect(calls.filter(text => text.includes('Pelear listo'))).toHaveLength(1);
  });

  it('B2: expone encabezados y landmarks sin cambiar el layout', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('main.terminal h1')?.classList.contains('sr-only')).toBe(true);
    expect(element.querySelector('#log-heading')?.tagName).toBe('H2');
    expect(element.querySelector('.scrollback')?.getAttribute('aria-labelledby')).toBe('log-heading');
    expect(element.querySelector('.status-bar')?.getAttribute('aria-labelledby')).toBe('hud-heading');
  });

  it('B3: no fuerza autofocus en el input', () => {
    const input = (fixture.nativeElement as HTMLElement).querySelector('.prompt-input') as HTMLInputElement;
    expect(input.hasAttribute('autofocus')).toBe(false);
  });

  it('O20: la ayuda se agrupa en encabezados y listas manteniendo <pre>', async () => {
    await typeAndSubmit('help');
    const scrollback = (fixture.nativeElement as HTMLElement).querySelector('.scrollback') as HTMLElement;

    const headings = Array.from(scrollback.querySelectorAll('[role="heading"]'));
    expect(headings.map(node => node.textContent ?? '').join('\n')).toContain('EMPEZAR ACÁ');
    // El `===` sigue en el texto visual, pero el nombre accesible va limpio.
    expect(headings[0].textContent).toContain('===');
    expect(headings[0].getAttribute('aria-label')).toBe('EMPEZAR ACÁ');
    expect(scrollback.querySelector('[role="list"]')).not.toBeNull();
    expect(scrollback.querySelectorAll('[role="listitem"]').length).toBeGreaterThan(0);
    expect(scrollback.querySelectorAll('pre').length).toBeGreaterThan(0);
  });

  it('O20: los créditos tienen título semántico', async () => {
    const stateService = TestBed.inject(GameStateService);
    stateService.setState({
      ...engine.state,
      totalCoffee: 100000,
      defeatedBosses: ['a', 'b', 'c', 'd', 'e', 'f']
    });
    await Promise.resolve();
    fixture.detectChanges();
    await typeAndSubmit('credits');

    const heading = (fixture.nativeElement as HTMLElement)
      .querySelector('.scrollback [role="heading"]');
    expect(heading?.textContent).toContain("🏆 ANCLETO'S COFFEE WORLD");
  });
});
