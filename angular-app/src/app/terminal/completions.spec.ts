import { COMMANDS_COMPLETIONS, CompletionState, complete } from './completions';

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
  it('completa el primer token contra los comandos', () => {
    expect(complete('exp', state)).toEqual(['explore']);
    expect(complete('his', state)).toEqual(['history']);
  });

  it('devuelve varias coincidencias cuando el prefijo es ambiguo', () => {
    const candidates = complete('sta', state);
    expect(candidates).toEqual(['status']);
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
    expect(complete('list ', state)).toEqual(['list achievements', 'list upgrades']);
  });

  it('no rompe cuando no hay candidato', () => {
    expect(complete('zzz', state)).toEqual([]);
    expect(complete('status ', state)).toEqual([]);
    expect(complete('   ', state)).toEqual([...COMMANDS_COMPLETIONS].sort((a, b) => a.localeCompare(b, 'es')));
  });
});
