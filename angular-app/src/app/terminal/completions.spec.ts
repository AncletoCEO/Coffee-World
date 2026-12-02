import { COMMANDS_COMPLETIONS, CompletionState, complete, suggestCommands } from './completions';
import { createInitialState } from '../game-engine/game-engine';
import { runCommand } from '../game-engine/commands';

const state: CompletionState = { upgrades: { upgrade1: {}, upgrade2: {} } };

describe('COMMANDS_COMPLETIONS', () => {
  it('incluye los comandos visibles del help y los locales', () => {
    expect(COMMANDS_COMPLETIONS).toContain('help');
    expect(COMMANDS_COMPLETIONS).toContain('explore');
    expect(COMMANDS_COMPLETIONS).toContain('story');
    expect(COMMANDS_COMPLETIONS).toContain('clear');
    expect(COMMANDS_COMPLETIONS).toContain('history');
  });
});

describe('complete', () => {
  it('completa el primer token contra los comandos (canónicos y alias)', () => {
    expect(complete('exp', state)).toEqual(['explorar', 'explore']);
    expect(complete('his', state)).toEqual(['historia', 'historial', 'history']);
  });

  it('devuelve varias coincidencias cuando el prefijo es ambiguo', () => {
    const candidates = complete('sta', state);
    expect(candidates).toEqual(['stats', 'status']);
    expect(complete('s', state).length).toBeGreaterThan(1);
  });

  it('completa dungeons al completar explore', () => {
    const candidates = complete('explore ', state);
    expect(candidates).toContain('explore bodega secreta');
    expect(candidates).toContain('explore oficina central');
  });

  it('filtra los argumentos por prefijo', () => {
    expect(complete('explore casa', state)).toEqual([
      'explore casa damian',
      'explore casa de damian',
      'explore casa de damián'
    ]);
  });

  it('completa upgrades en buy con aliases y con el estado', () => {
    expect(complete('buy ma', state)).toContain('buy machine');
    expect(complete('buy upgrade', state)).toEqual(['buy upgrade1', 'buy upgrade2']);
  });

  it('completa las categorías de list', () => {
    expect(complete('list a', state)).toEqual(['list achievements']);
    expect(complete('list u', state)).toEqual(['list upgrades']);
    expect(complete('list m', state)).toEqual(['list mejoras']);
  });

  it('completa los comandos de help <comando>', () => {
    expect(complete('help com', state)).toEqual(['help comprar']);
    expect(complete('help lista ', state)).toEqual(['help lista logros', 'help lista mejoras']);
  });

  it('no rompe cuando no hay candidato', () => {
    expect(complete('zzz', state)).toEqual([]);
    expect(complete('status ', state)).toEqual([]);
    expect(complete('   ', state)).toEqual([...COMMANDS_COMPLETIONS].sort((a, b) => a.localeCompare(b, 'es')));
  });
});

describe('suggestCommands', () => {
  it('no sugiere nada con la entrada vacía', () => {
    expect(suggestCommands('   ', createInitialState())).toEqual([]);
  });

  it('sugiere comandos con etiqueta en español y descripción al escribir un prefijo', () => {
    const suggestions = suggestCommands('he', createInitialState());
    expect(suggestions.map(item => item.value)).toContain('ayuda');
    expect(suggestions.map(item => item.value)).not.toContain('help');
    expect(suggestions.find(item => item.value === 'ayuda')?.description).toContain('comandos');
  });

  it('oculta comandos bloqueados por el estado', () => {
    const state = createInitialState();
    expect(suggestCommands('jue', state)).toEqual([]);
    state.thursdayModeUnlocked = true;
    expect(suggestCommands('jue', state).map(item => item.value)).toContain('jueves');
  });

  it('muestra las mazmorras en español y marca las bloqueadas con candado', () => {
    const suggestions = suggestCommands('explorar ', createInitialState());
    const byValue = new Map(suggestions.map(item => [item.value, item.description]));
    expect(byValue.get('explorar sala de reuniones')).toContain('disponible');
    expect(byValue.get('explorar oficina central')).toContain('🔒');
  });

  it('respeta el límite de sugerencias', () => {
    expect(suggestCommands('', createInitialState(), 3)).toHaveLength(0);
    expect(suggestCommands('s', createInitialState(), 3)).toHaveLength(3);
  });

  it('las sugerencias de comprar generan comandos que buy acepta', () => {
    const state = createInitialState();
    state.coffee = 1e9;
    const values = suggestCommands('comprar ', state, 100)
      .map(item => item.value)
      .filter(value => value.startsWith('comprar '));

    expect(values.length).toBeGreaterThan(5);
    for (const value of values) {
      const out = runCommand(state, value, { devMode: false, now: 0, random: () => 0.5 });
      expect(out.messages.join(' '), value).not.toContain('No existe');
    }
  });

  it('la alcanzabilidad usa el costo real, no el redondeado', () => {
    const state = createInitialState();
    state.upgrades.upgrade1.owned = 2; // costo real 13,225
    state.coffee = 13.1;
    const item = suggestCommands('comprar maquina', state)
      .find(suggestion => suggestion.value === 'comprar maquina verde');

    expect(item?.description).toContain('✖ faltan 1');
  });
});
