import { COMMANDS_COMPLETIONS, suggestCommands } from './completions';
import { createInitialState } from '../game-engine/game-engine';

describe('COMMANDS_COMPLETIONS', () => {
  it('incluye los comandos visibles del help y los locales', () => {
    expect(COMMANDS_COMPLETIONS).toContain('help');
    expect(COMMANDS_COMPLETIONS).toContain('explore');
    expect(COMMANDS_COMPLETIONS).toContain('story');
    expect(COMMANDS_COMPLETIONS).toContain('clear');
    expect(COMMANDS_COMPLETIONS).toContain('history');
  });
});

describe('suggestCommands', () => {
  it('no sugiere nada con la entrada vacía', () => {
    expect(suggestCommands('   ', createInitialState())).toEqual([]);
  });

  it('sugiere con la etiqueta en español y su descripción', () => {
    const suggestions = suggestCommands('ay', createInitialState());
    expect(suggestions.map(item => item.value)).toContain('ayuda');
    expect(suggestions.map(item => item.value)).not.toContain('help');
    expect(suggestions.find(item => item.value === 'ayuda')?.description).toContain('comandos');
  });

  it('filtra por la etiqueta visible, no por alias en inglés', () => {
    const values = suggestCommands('c', createInitialState()).map(item => item.value);
    expect(values).toContain('comprar');
    expect(values).not.toContain('ayuda');
    expect(values).not.toContain('limpiar');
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
    expect(suggestCommands('c', createInitialState(), 3)).toHaveLength(3);
  });
});
