import { formatNumber } from './format';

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
