import { LineSeverity, classifyLine } from './line-format';

describe('classifyLine', () => {
  it('marca como input las líneas ecoadas con >', () => {
    expect(classifyLine('> status')).toBe('input');
  });

  it('marca como error los mensajes de fallo', () => {
    expect(classifyLine('❌ No te alcanza: necesitás 100 café y tenés 0.')).toBe('error');
    expect(classifyLine('❓ No conozco "foo". Escribí "help" o "ayuda".')).toBe('error');
    expect(classifyLine('Necesitás 100 de café.')).toBe('error');
    expect(classifyLine('🧱 Pared. Probá otra dirección.')).toBe('error');
    expect(classifyLine('🔒 Cafetería Oscura se abre en el acto 2.')).toBe('error');
    expect(classifyLine('El jefe está bloqueado.')).toBe('error');
  });

  it('marca como warning los avisos', () => {
    expect(classifyLine('⚠️ Cuidado con el boss.')).toBe('warning');
  });

  it('marca como éxito los logros y compras', () => {
    expect(classifyLine('✅ Logro desbloqueado.')).toBe('success');
    expect(classifyLine('Compraste Máquina Verde. CPS: 12.')).toBe('success');
    expect(classifyLine('🏆 ¡LOGRO: Primer café!')).toBe('success');
    expect(classifyLine('¡LOGRO desbloqueado: Primer café!')).toBe('success');
  });

  it('deja en info el resto, incluido el texto vacío', () => {
    expect(classifyLine('Bienvenido a Ancleto\'s Coffee World.')).toBe('info');
    expect(classifyLine('')).toBe('info');
  });

  it('devuelve siempre una severidad conocida', () => {
    const severities: readonly LineSeverity[] = ['input', 'error', 'success', 'warning', 'info'];
    expect(severities).toContain(classifyLine('Puntos: 3/10'));
  });
});
