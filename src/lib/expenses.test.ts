import {
  formatAmount,
  isoDateToFinnish,
  parseAmountInput,
  parseFinnishDate,
} from '@/lib/expenses';

describe('parseFinnishDate', () => {
  it('parses a valid pp.kk.vvvv date into ISO', () => {
    expect(parseFinnishDate('5.3.2026')).toBe('2026-03-05');
  });

  it('accepts zero-padded input', () => {
    expect(parseFinnishDate('05.03.2026')).toBe('2026-03-05');
  });

  it('accepts February 29 in a leap year', () => {
    expect(parseFinnishDate('29.2.2028')).toBe('2028-02-29');
  });

  it('rejects February 29 outside a leap year', () => {
    expect(parseFinnishDate('29.2.2026')).toBeNull();
  });

  it('rejects April 31, which does not exist', () => {
    expect(parseFinnishDate('31.4.2026')).toBeNull();
  });

  it('rejects an out-of-range month', () => {
    expect(parseFinnishDate('1.13.2026')).toBeNull();
  });

  it('rejects a day of 0', () => {
    expect(parseFinnishDate('0.3.2026')).toBeNull();
  });

  it('rejects malformed input', () => {
    expect(parseFinnishDate('not a date')).toBeNull();
    expect(parseFinnishDate('2026-03-05')).toBeNull();
    expect(parseFinnishDate('')).toBeNull();
  });
});

describe('isoDateToFinnish', () => {
  it('reformats an ISO date as pp.kk.vvvv, keeping zero-padding', () => {
    expect(isoDateToFinnish('2026-03-05')).toBe('05.03.2026');
  });
});

describe('formatAmount', () => {
  it('formats with a comma decimal and euro sign', () => {
    expect(formatAmount(12.5)).toBe('12,50 €');
  });

  it('rounds to two decimals', () => {
    expect(formatAmount(12.345)).toBe('12,35 €');
  });

  it('formats zero', () => {
    expect(formatAmount(0)).toBe('0,00 €');
  });
});

describe('parseAmountInput', () => {
  it('parses a comma decimal', () => {
    expect(parseAmountInput('12,50')).toBe(12.5);
  });

  it('parses a period decimal', () => {
    expect(parseAmountInput('12.50')).toBe(12.5);
  });

  it('rejects an empty string', () => {
    expect(parseAmountInput('')).toBeNull();
  });

  it('rejects non-numeric input', () => {
    expect(parseAmountInput('abc')).toBeNull();
  });

  it('rejects zero and negative amounts', () => {
    expect(parseAmountInput('0')).toBeNull();
    expect(parseAmountInput('-5')).toBeNull();
  });
});
