import {
  countDaysInRange,
  elapsedPercentage,
  formatPeriodLabel,
  getPeriodRange,
  getPreviousRange,
  shiftReferenceDate,
} from '@/lib/period';

describe('getPeriodRange', () => {
  it('returns the Monday-to-Sunday week containing the reference date', () => {
    // Wednesday 2026-03-04
    const range = getPeriodRange('week', new Date(2026, 2, 4));
    expect(range).toEqual({ startIso: '2026-03-02', endIso: '2026-03-08' });
  });

  it('treats Sunday as the last day of its week, not the first of the next', () => {
    // Sunday 2026-03-08
    const range = getPeriodRange('week', new Date(2026, 2, 8));
    expect(range).toEqual({ startIso: '2026-03-02', endIso: '2026-03-08' });
  });

  it('returns the calendar month containing the reference date', () => {
    const range = getPeriodRange('month', new Date(2026, 1, 15));
    expect(range).toEqual({ startIso: '2026-02-01', endIso: '2026-02-28' });
  });

  it('includes February 29 in a leap year', () => {
    const range = getPeriodRange('month', new Date(2028, 1, 1));
    expect(range).toEqual({ startIso: '2028-02-01', endIso: '2028-02-29' });
  });

  it('returns the calendar year containing the reference date', () => {
    const range = getPeriodRange('year', new Date(2026, 5, 1));
    expect(range).toEqual({ startIso: '2026-01-01', endIso: '2026-12-31' });
  });
});

describe('shiftReferenceDate', () => {
  it('moves a week forward and backward by 7 days', () => {
    const start = new Date(2026, 2, 4);
    expect(shiftReferenceDate('week', start, 1).getDate()).toBe(11);
    expect(shiftReferenceDate('week', start, -1).getDate()).toBe(25);
  });

  it('moves a month forward across a year boundary', () => {
    const december = new Date(2026, 11, 15);
    const next = shiftReferenceDate('month', december, 1);
    expect(next.getFullYear()).toBe(2027);
    expect(next.getMonth()).toBe(0);
  });

  it('moves a year forward, keeping the month', () => {
    const date = new Date(2026, 5, 15);
    const next = shiftReferenceDate('year', date, 1);
    expect(next.getFullYear()).toBe(2027);
    expect(next.getMonth()).toBe(5);
  });
});

describe('countDaysInRange', () => {
  it('counts a single day as 1', () => {
    expect(countDaysInRange({ startIso: '2026-03-01', endIso: '2026-03-01' })).toBe(1);
  });

  it('counts an inclusive range', () => {
    expect(countDaysInRange({ startIso: '2026-03-01', endIso: '2026-03-31' })).toBe(31);
  });

  it('counts across a month boundary', () => {
    expect(countDaysInRange({ startIso: '2026-02-25', endIso: '2026-03-02' })).toBe(6);
  });
});

describe('getPreviousRange', () => {
  it('returns the immediately preceding range of the same length', () => {
    const previous = getPreviousRange({ startIso: '2026-03-01', endIso: '2026-03-31' });
    expect(previous).toEqual({ startIso: '2026-01-29', endIso: '2026-02-28' });
  });

  it('matches the length of a single-day range', () => {
    const previous = getPreviousRange({ startIso: '2026-03-05', endIso: '2026-03-05' });
    expect(previous).toEqual({ startIso: '2026-03-04', endIso: '2026-03-04' });
  });
});

describe('elapsedPercentage', () => {
  function mockToday(year: number, month: number, day: number) {
    jest.useFakeTimers().setSystemTime(new Date(year, month - 1, day));
  }

  afterEach(() => {
    jest.useRealTimers();
  });

  it('is 0 before the range starts', () => {
    mockToday(2026, 2, 1);
    expect(elapsedPercentage({ startIso: '2026-03-01', endIso: '2026-03-31' })).toBe(0);
  });

  it('is 100 after the range ends', () => {
    mockToday(2026, 4, 1);
    expect(elapsedPercentage({ startIso: '2026-03-01', endIso: '2026-03-31' })).toBe(100);
  });

  it('is proportional to how far into the range today is', () => {
    mockToday(2026, 3, 16);
    // Day 16 of 31 -> 16/31
    expect(elapsedPercentage({ startIso: '2026-03-01', endIso: '2026-03-31' })).toBeCloseTo(
      (16 / 31) * 100
    );
  });
});

describe('formatPeriodLabel', () => {
  it('formats a month as "Kuukausi vuosi"', () => {
    const range = { startIso: '2026-02-01', endIso: '2026-02-28' };
    expect(formatPeriodLabel('month', range)).toBe('Helmikuu 2026');
  });

  it('formats a year as just the year', () => {
    const range = { startIso: '2026-01-01', endIso: '2026-12-31' };
    expect(formatPeriodLabel('year', range)).toBe('2026');
  });

  it('formats a same-year custom range without repeating the year', () => {
    const range = { startIso: '2026-03-01', endIso: '2026-03-15' };
    expect(formatPeriodLabel('custom', range)).toBe('1.3.–15.3.2026');
  });

  it('formats a cross-year custom range with both years', () => {
    const range = { startIso: '2025-12-20', endIso: '2026-01-05' };
    expect(formatPeriodLabel('custom', range)).toBe('20.12.2025–5.1.2026');
  });
});
