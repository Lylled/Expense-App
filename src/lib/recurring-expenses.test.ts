import { addPeriod } from '@/lib/recurring-expenses';

describe('addPeriod', () => {
  it('adds 7 days for a weekly frequency', () => {
    expect(addPeriod('2026-03-04', 'weekly')).toBe('2026-03-11');
  });

  it('adds a week across a month boundary', () => {
    expect(addPeriod('2026-03-28', 'weekly')).toBe('2026-04-04');
  });

  it('adds a month, keeping the day of month', () => {
    expect(addPeriod('2026-03-15', 'monthly')).toBe('2026-04-15');
  });

  it('adds a month across a year boundary', () => {
    expect(addPeriod('2026-12-15', 'monthly')).toBe('2027-01-15');
  });

  it('rolls over when the day does not exist in the next month', () => {
    // JS Date's own overflow behavior (31.01 + 1 month -> 03.03, since
    // February only has 28 days in 2026) - addPeriod relies on this rather
    // than clamping, so a monthly series started on the 31st will drift.
    expect(addPeriod('2026-01-31', 'monthly')).toBe('2026-03-03');
  });

  it('adds a year, keeping month and day', () => {
    expect(addPeriod('2026-03-15', 'yearly')).toBe('2027-03-15');
  });

  it('adds a year across a leap day', () => {
    expect(addPeriod('2028-02-29', 'yearly')).toBe('2029-03-01');
  });
});
