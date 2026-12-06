import { dueOccurrenceDates, occurrenceDate, splitFailure } from '@/lib/recurring-expenses';

describe('occurrenceDate', () => {
  it('is the start date itself for occurrence 0', () => {
    expect(occurrenceDate('2026-03-04', 'monthly', 0)).toBe('2026-03-04');
  });

  it('adds 7 days per occurrence for a weekly frequency', () => {
    expect(occurrenceDate('2026-03-04', 'weekly', 1)).toBe('2026-03-11');
    expect(occurrenceDate('2026-03-28', 'weekly', 1)).toBe('2026-04-04');
  });

  it('counts weeks in calendar days across a daylight-saving change', () => {
    // Finland moves clocks forward on 29.03.2026.
    expect(occurrenceDate('2026-03-23', 'weekly', 2)).toBe('2026-04-06');
  });

  it('adds a month, keeping the day of month', () => {
    expect(occurrenceDate('2026-03-15', 'monthly', 1)).toBe('2026-04-15');
    expect(occurrenceDate('2026-12-15', 'monthly', 1)).toBe('2027-01-15');
  });

  it("clamps to the month's last day instead of rolling over into the next month", () => {
    expect(occurrenceDate('2026-01-31', 'monthly', 1)).toBe('2026-02-28');
    expect(occurrenceDate('2028-01-31', 'monthly', 1)).toBe('2028-02-29');
    expect(occurrenceDate('2026-01-31', 'monthly', 3)).toBe('2026-04-30');
  });

  it('does not drift: a series on the 31st is back on the 31st after a short month', () => {
    expect(occurrenceDate('2026-01-31', 'monthly', 2)).toBe('2026-03-31');
  });

  it('adds a year, keeping month and day', () => {
    expect(occurrenceDate('2026-03-15', 'yearly', 1)).toBe('2027-03-15');
  });

  it('puts a leap-day series on 28.02 in common years and back on 29.02 in leap years', () => {
    expect(occurrenceDate('2028-02-29', 'yearly', 1)).toBe('2029-02-28');
    expect(occurrenceDate('2028-02-29', 'yearly', 4)).toBe('2032-02-29');
  });
});

describe('dueOccurrenceDates', () => {
  const series = {
    start_date: '2026-01-31',
    last_generated_date: '2026-01-31',
    end_date: null,
    frequency: 'monthly' as const,
  };

  it('lists every occurrence after last_generated_date up to the horizon, inclusive', () => {
    expect(dueOccurrenceDates(series, '2026-04-30')).toEqual(['2026-02-28', '2026-03-31', '2026-04-30']);
  });

  it('continues from where generation stopped', () => {
    expect(dueOccurrenceDates({ ...series, last_generated_date: '2026-03-31' }, '2026-05-31')).toEqual([
      '2026-04-30',
      '2026-05-31',
    ]);
  });

  it('leaves out the end date itself and everything after it', () => {
    expect(dueOccurrenceDates({ ...series, end_date: '2026-03-31' }, '2026-12-31')).toEqual(['2026-02-28']);
  });

  it('keeps the original day of the month after a split at a clamped occurrence', () => {
    // Rent due on the 31st, its 28.02 occurrence edited "this and future":
    // the new series starts on 28.02 but is anchored to 31.01.
    const split = {
      ...series,
      start_date: '2026-02-28',
      last_generated_date: '2026-02-28',
      anchor_date: '2026-01-31',
    };
    expect(dueOccurrenceDates(split, '2026-05-31')).toEqual(['2026-03-31', '2026-04-30', '2026-05-31']);
  });

  it('is empty when nothing new is due', () => {
    expect(dueOccurrenceDates({ ...series, last_generated_date: '2026-04-30' }, '2026-04-30')).toEqual([]);
  });

  it('never adds a second occurrence to a month a drifted (pre-fix) series already reached', () => {
    // A series generated before the fix stopped on 03.12 instead of 31.12 -
    // the next one belongs in January, not on 31.12 as well.
    expect(dueOccurrenceDates({ ...series, last_generated_date: '2028-12-03' }, '2029-02-28')).toEqual([
      '2029-01-31',
      '2029-02-28',
    ]);
  });

  it('works for weekly series', () => {
    expect(
      dueOccurrenceDates(
        { start_date: '2026-03-02', last_generated_date: '2026-03-09', end_date: null, frequency: 'weekly' },
        '2026-03-30'
      )
    ).toEqual(['2026-03-16', '2026-03-23', '2026-03-30']);
  });
});

describe('splitFailure', () => {
  it('recognizes an occurrence that is no longer in the series as already moved', () => {
    // A retry after a lost response, or a list older than a split made
    // elsewhere: the split already happened.
    expect(splitFailure({ code: 'P0002', message: 'Muokattavaa menoa ei löytynyt.' })).toEqual({
      message: 'Muokattavaa menoa ei löytynyt.',
      alreadyMoved: true,
    });
  });

  it('treats any other error as a plain failure', () => {
    expect(splitFailure({ code: '42501', message: 'Toistuvaa kulua ei löytynyt.' }).alreadyMoved).toBe(false);
    expect(splitFailure({ message: 'Failed to fetch' }).alreadyMoved).toBe(false);
  });
});
