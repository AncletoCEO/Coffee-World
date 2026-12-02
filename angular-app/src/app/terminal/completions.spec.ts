import { COMMANDS_COMPLETIONS, suggestCommands } from './completions';
import { createInitialState } from '../game-engine/game-engine';
import { runCommand } from '../game-engine/commands';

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

  it('matchea labels y alias mostrando el label ES', () => {
    const byValue = new Map(
      suggestCommands('c', createInitialState()).map(item => [item.value, item.label])
    );
    expect(byValue.get('comprar')).toBe('comprar');
    expect(byValue.get('ayuda')).toContain('ayuda');
    expect(byValue.get('ayuda')).toContain('comandos');
    expect(byValue.get('limpiar')).toContain('limpiar');
    expect(byValue.get('limpiar')).toContain('clear');
  });

  it('matchea alias EN y muestra el label ES (w/work → trabajar)', () => {
    const work = suggestCommands('w', createInitialState()).find(item => item.value === 'trabajar');
    expect(work?.label).toContain('trabajar');
    expect(work?.label).toContain('work');
    const buy = suggestCommands('buy', createInitialState()).find(item => item.value === 'comprar');
    expect(buy?.label).toContain('comprar');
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

describe('sugerencias de compra', () => {
  it('generan comandos que buy acepta', () => {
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
