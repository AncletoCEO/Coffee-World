import { buildLogBlocks, isHeadingLine, isListItemLine } from './log-view';

describe('buildLogBlocks', () => {
  it('reconoce encabezados de ayuda, panel y créditos', () => {
    expect(isHeadingLine('=== COMANDOS ===')).toBe(true);
    expect(isHeadingLine('=== GUION DESBLOQUEADO ===')).toBe(true);
    expect(isHeadingLine('⏰ FELIZ JUEVES — 09:00 (faltan 15h 00m)')).toBe(true);
    expect(isHeadingLine("🏆 ANCLETO'S COFFEE WORLD")).toBe(true);
    expect(isHeadingLine('Ganaste 20 café.')).toBe(false);
  });

  it('reconoce ítems numerados y viñetas', () => {
    expect(isListItemLine('1. trabajar (work) — ganá café')).toBe(true);
    expect(isListItemLine('• Reunión Improvisada (×0,5) — quedan 2 min')).toBe(true);
    expect(isListItemLine('   Escribí: explorar sala de reuniones')).toBe(false);
  });

  it('agrupa ítems consecutivos en una lista y conserva el resto como líneas', () => {
    const blocks = buildLogBlocks([
      '=== COMANDOS ===',
      '1. trabajar (work)',
      '2. comprar maquina',
      'Ganaste 20 café.'
    ]);

    expect(blocks[0]).toMatchObject({
      kind: 'heading',
      text: '=== COMANDOS ===',
      label: 'COMANDOS'
    });
    expect(blocks[1]).toMatchObject({ kind: 'list', items: ['1. trabajar (work)', '2. comprar maquina'] });
    expect(blocks[2]).toMatchObject({ kind: 'line', text: 'Ganaste 20 café.' });
  });

  it('el nombre accesible del encabezado no incluye los === decorativos', () => {
    const [heading] = buildLogBlocks(['=== EMPEZAR ACÁ ===']);

    expect(heading).toMatchObject({ kind: 'heading', text: '=== EMPEZAR ACÁ ===', label: 'EMPEZAR ACÁ' });
  });

  it('separa listas no consecutivas', () => {
    const blocks = buildLogBlocks(['• uno', 'Texto', '• dos']);

    expect(blocks.filter(block => block.kind === 'list')).toHaveLength(2);
    expect(blocks[1]).toMatchObject({ kind: 'line', text: 'Texto' });
  });

  it('no agrupa ítems consecutivos de distinta severidad', () => {
    const blocks = buildLogBlocks(['✅ Compraste Máquina Verde.', '⚠️ Cuidado con el jefe.']);

    expect(blocks.every(block => block.kind === 'line')).toBe(true);
  });
});
