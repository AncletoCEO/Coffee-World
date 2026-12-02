import { formatEffective, formatMultiplier, formatNumber } from './format';

describe('formatNumber', () => {
  it('deja intactos los números menores a mil', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(999)).toBe('999');
  });

  it('abrevia miles con coma decimal', () => {
    expect(formatNumber(1500)).toBe('1,5 k');
    expect(formatNumber(950_000)).toBe('950 k');
  });

  it('abrevia millones', () => {
    expect(formatNumber(1_200_000)).toBe('1,2 M');
  });

  it('conserva el signo en negativos', () => {
    expect(formatNumber(-999)).toBe('-999');
    expect(formatNumber(-1500)).toBe('-1,5 k');
  });

  it('promueve el sufijo cuando el redondeo llega a mil', () => {
    expect(formatNumber(999_999)).toBe('1 M');
    expect(formatNumber(999_999_999)).toBe('1 B');
  });

  it('no muestra decimales cuando el valor es exacto', () => {
    expect(formatNumber(3000)).toBe('3 k');
  });
});

describe('formatMultiplier', () => {
  it('muestra enteros sin decimales', () => {
    expect(formatMultiplier(3)).toBe('3');
    expect(formatMultiplier(1)).toBe('1');
  });

  it('conserva los decimales de las maldiciones', () => {
    expect(formatMultiplier(0.15)).toBe('0,15');
    expect(formatMultiplier(0.5)).toBe('0,5');
    expect(formatMultiplier(1.5)).toBe('1,5');
  });

  it('abrevia los multiplicadores grandes y cae en 1 si no es finito', () => {
    expect(formatMultiplier(120)).toBe('120');
    expect(formatMultiplier(Number.NaN)).toBe('1');
  });
});

describe('formatEffective', () => {
  it('muestra enteros sin decimales y no enteros con dos decimales y coma', () => {
    expect(formatEffective(10)).toBe('10');
    expect(formatEffective(8.75)).toBe('8,75');
    expect(formatEffective(0.15)).toBe('0,15');
  });
});
