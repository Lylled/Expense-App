export type PeriodKind = 'week' | 'month' | 'year' | 'custom' | 'allTime';

export type DateRange = {
  /** Inclusive, "YYYY-MM-DD". */
  startIso: string;
  /** Inclusive, "YYYY-MM-DD". */
  endIso: string;
};

const FINNISH_MONTHS = [
  'Tammikuu',
  'Helmikuu',
  'Maaliskuu',
  'Huhtikuu',
  'Toukokuu',
  'Kesäkuu',
  'Heinäkuu',
  'Elokuu',
  'Syyskuu',
  'Lokakuu',
  'Marraskuu',
  'Joulukuu',
];

/** A month's Finnish name, capitalized as in a heading ("Joulukuu"). */
export function finnishMonthName(monthIndex: number): string {
  return FINNISH_MONTHS[monthIndex];
}

const MS_PER_DAY = 86_400_000;

function toIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Parses "YYYY-MM-DD" as a local-time Date rather than `new Date(iso)`,
// which the spec parses as UTC and would shift the displayed day in
// timezones behind UTC.
function fromIso(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

/** Monday of the week containing `date` (Finland's week starts on Monday). */
function startOfWeek(date: Date): Date {
  const day = date.getDay(); // 0 = Sunday
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(date, diff);
}

/** The week/month/year range containing `referenceDate`. */
export function getPeriodRange(kind: 'week' | 'month' | 'year', referenceDate: Date): DateRange {
  if (kind === 'week') {
    const start = startOfWeek(referenceDate);
    return { startIso: toIso(start), endIso: toIso(addDays(start, 6)) };
  }
  if (kind === 'month') {
    const start = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1);
    const end = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 0);
    return { startIso: toIso(start), endIso: toIso(end) };
  }
  const start = new Date(referenceDate.getFullYear(), 0, 1);
  const end = new Date(referenceDate.getFullYear(), 11, 31);
  return { startIso: toIso(start), endIso: toIso(end) };
}

/** Moves the reference date to the previous/next week, month, or year. */
export function shiftReferenceDate(
  kind: 'week' | 'month' | 'year',
  referenceDate: Date,
  direction: 1 | -1
): Date {
  if (kind === 'week') return addDays(referenceDate, direction * 7);
  if (kind === 'month') {
    return new Date(referenceDate.getFullYear(), referenceDate.getMonth() + direction, 1);
  }
  return new Date(referenceDate.getFullYear() + direction, referenceDate.getMonth(), 1);
}

export function countDaysInRange(range: DateRange): number {
  const start = fromIso(range.startIso);
  const end = fromIso(range.endIso);
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1;
}

/** The immediately preceding range of the same number of days - what a
 * custom range is compared with. Week/month/year compare with the previous
 * calendar period instead (getComparison). */
export function getPreviousRange(range: DateRange): DateRange {
  const start = fromIso(range.startIso);
  const lengthDays = countDaysInRange(range);
  const previousEnd = addDays(start, -1);
  const previousStart = addDays(previousEnd, -(lengthDays - 1));
  return { startIso: toIso(previousStart), endIso: toIso(previousEnd) };
}

function minIso(a: string, b: string): string {
  return a < b ? a : b;
}

/** The calendar period just before `range` for week/month/year (a month is
 * compared with the previous month, not with the same number of days
 * before it), or the equally long range just before it for a custom one. */
function previousPeriod(kind: 'week' | 'month' | 'year' | 'custom', range: DateRange): DateRange {
  if (kind === 'custom') return getPreviousRange(range);
  return getPeriodRange(kind, shiftReferenceDate(kind, fromIso(range.startIso), -1));
}

export type Comparison = {
  /** The part of the chosen period that's compared - all of it, or up to
   * today while it's still in progress. */
  current: DateRange;
  previous: DateRange;
  /** True while the period is in progress: then only its days so far are
   * compared, against the same days of the previous period - comparing
   * three days of December with all of November would always read as a
   * huge drop. */
  partial: boolean;
};

/** What Koosteet's "vs. previous period" compares, or null when there's
 * nothing to compare yet (a period that hasn't started). */
export function getComparison(
  kind: 'week' | 'month' | 'year' | 'custom',
  range: DateRange,
  todayIso: string
): Comparison | null {
  if (todayIso < range.startIso) return null;
  const previous = previousPeriod(kind, range);
  const partial = kind !== 'custom' && todayIso < range.endIso;
  if (!partial) return { current: range, previous, partial: false };

  const elapsedDays = countDaysInRange({ startIso: range.startIso, endIso: todayIso });
  const previousEnd = toIso(addDays(fromIso(previous.startIso), elapsedDays - 1));
  return {
    current: { startIso: range.startIso, endIso: todayIso },
    previous: { startIso: previous.startIso, endIso: minIso(previousEnd, previous.endIso) },
    partial: true,
  };
}

/** How far into the range today is, 0-100 - a past range reads 100, a
 * future one reads 0. For comparing budget pace against the calendar. */
export function elapsedPercentage(range: DateRange): number {
  const todayIso = toIso(new Date());
  if (todayIso < range.startIso) return 0;
  if (todayIso > range.endIso) return 100;

  const totalDays = countDaysInRange(range);
  const elapsedDays = countDaysInRange({ startIso: range.startIso, endIso: todayIso });
  return (elapsedDays / totalDays) * 100;
}

export function formatPeriodLabel(kind: PeriodKind, range: DateRange): string {
  const start = fromIso(range.startIso);
  const end = fromIso(range.endIso);

  if (kind === 'month') return `${FINNISH_MONTHS[start.getMonth()]} ${start.getFullYear()}`;
  if (kind === 'year') return String(start.getFullYear());

  const startLabel =
    start.getFullYear() === end.getFullYear()
      ? `${start.getDate()}.${start.getMonth() + 1}.`
      : `${start.getDate()}.${start.getMonth() + 1}.${start.getFullYear()}`;
  const endLabel = `${end.getDate()}.${end.getMonth() + 1}.${end.getFullYear()}`;
  return `${startLabel}–${endLabel}`;
}
