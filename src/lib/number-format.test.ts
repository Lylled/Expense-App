import { formatNumber, formatPercent } from '@/lib/number-format';

const NBSP = ' ';

describe('formatNumber', () => {
  it('groups thousands with a space and uses a decimal comma', () => {
    expect(formatNumber(25307.19, 2)).toBe(`25${NBSP}307,19`);
    expect(formatNumber(99999999.99, 2)).toBe(`99${NBSP}999${NBSP}999,99`);
  });

  it('leaves numbers under a thousand ungrouped', () => {
    expect(formatNumber(999.5, 2)).toBe('999,50');
    expect(formatNumber(0, 2)).toBe('0,00');
  });

  it('writes no decimal part when asked for none', () => {
    expect(formatNumber(1234.4, 0)).toBe(`1${NBSP}234`);
  });

  it('keeps the sign of a negative number, but not of one that rounds to zero', () => {
    expect(formatNumber(-87.34, 1)).toBe('-87,3');
    expect(formatNumber(-0.004, 2)).toBe('0,00');
  });
});

describe('formatPercent', () => {
  it('writes a percentage the Finnish way, with a space before the sign', () => {
    expect(formatPercent(17.4)).toBe(`17${NBSP}%`);
    expect(formatPercent(-87.34, 1)).toBe(`-87,3${NBSP}%`);
  });

  it('can mark an increase with a plus', () => {
    expect(formatPercent(12.5, 1, { signed: true })).toBe(`+12,5${NBSP}%`);
    expect(formatPercent(0, 1, { signed: true })).toBe(`0,0${NBSP}%`);
  });
});
