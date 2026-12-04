import {
  describeUnchangedExpenses,
  fetchAllPages,
  EXPENSE_PAGE_SIZE,
  expensePageRange,
  formatAmount,
  formatAmountInput,
  mergeExpensePage,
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
  // A no-break space: Finnish groups thousands with a space, and neither it
  // nor the one before the euro sign may break a figure across lines.
  const NBSP = '\u00a0';

  it('formats with a comma decimal and euro sign', () => {
    expect(formatAmount(12.5)).toBe(`12,50${NBSP}€`);
  });

  it('groups thousands with a space', () => {
    expect(formatAmount(25307.19)).toBe(`25${NBSP}307,19${NBSP}€`);
  });

  it('rounds to two decimals', () => {
    expect(formatAmount(12.345)).toBe(`12,35${NBSP}€`);
  });

  it('formats zero', () => {
    expect(formatAmount(0)).toBe(`0,00${NBSP}€`);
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

  it('accepts the largest amount the database column can hold', () => {
    expect(parseAmountInput('99999999,99')).toBe(99_999_999.99);
  });

  it('rejects an amount too large for the database column', () => {
    expect(parseAmountInput('100000000')).toBeNull();
    expect(parseAmountInput('Infinity')).toBeNull();
  });

  it('rejects whitespace only, and trims around a number', () => {
    expect(parseAmountInput('   ')).toBeNull();
    expect(parseAmountInput(' 4,50 ')).toBe(4.5);
  });

  it('rejects non-numeric input', () => {
    expect(parseAmountInput('abc')).toBeNull();
  });

  it('rejects zero and negative amounts', () => {
    expect(parseAmountInput('0')).toBeNull();
    expect(parseAmountInput('-5')).toBeNull();
  });
});

describe('expensePageRange', () => {
  it('covers one page starting at the offset, inclusive', () => {
    expect(expensePageRange(0, 50)).toEqual([0, 49]);
    expect(expensePageRange(50, 50)).toEqual([50, 99]);
  });
});

describe('mergeExpensePage', () => {
  const row = (id: string) => ({ id }) as never;

  it('appends a page and keeps going while pages come back full', () => {
    const result = mergeExpensePage([row('a')], [row('b'), row('c')], 2);
    expect(result.expenses.map((e: { id: string }) => e.id)).toEqual(['a', 'b', 'c']);
    expect(result.hasMore).toBe(true);
  });

  it('stops when a page comes back short', () => {
    expect(mergeExpensePage([], [row('a')], 2).hasMore).toBe(false);
  });

  it('skips rows already loaded (a new expense shifts the next page by one)', () => {
    const result = mergeExpensePage([row('a'), row('b')], [row('b'), row('c')], 2);
    expect(result.expenses.map((e: { id: string }) => e.id)).toEqual(['a', 'b', 'c']);
  });
});

it('loads expenses in pages of 50', () => {
  expect(EXPENSE_PAGE_SIZE).toBe(50);
});

describe('fetchAllPages', () => {
  function pagedSource(total: number) {
    const rows = Array.from({ length: total }, (_, i) => i);
    const calls: [number, number][] = [];
    const fetchPage = async (from: number, to: number) => {
      calls.push([from, to]);
      return { data: rows.slice(from, to + 1), error: null };
    };
    return { fetchPage, calls };
  }

  it('keeps fetching past the first page until a short page comes back', async () => {
    const { fetchPage, calls } = pagedSource(2500);
    const result = await fetchAllPages(fetchPage, 1000);
    expect(result.error).toBeNull();
    expect(result.data).toHaveLength(2500);
    expect(calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it('asks once more after an exactly full last page, and stops on the empty one', async () => {
    const { fetchPage, calls } = pagedSource(2000);
    expect((await fetchAllPages(fetchPage, 1000)).data).toHaveLength(2000);
    expect(calls).toHaveLength(3);
  });

  it('returns nothing for an empty set', async () => {
    const { fetchPage } = pagedSource(0);
    expect(await fetchAllPages(fetchPage, 1000)).toEqual({ data: [], error: null });
  });

  it('reports an error from any page', async () => {
    let call = 0;
    const result = await fetchAllPages(async () => {
      call += 1;
      return call === 1 ? { data: [1, 2], error: null } : { data: null, error: { message: 'timeout' } };
    }, 2);
    expect(result.error).toBe('timeout');
  });
});

describe('describeUnchangedExpenses', () => {
  it('is null when every requested row changed', () => {
    expect(describeUnchangedExpenses('delete', 3, 3)).toBeNull();
  });

  it('explains that nothing changed because the rows were someone else\'s', () => {
    expect(describeUnchangedExpenses('delete', 2, 0)).toBe(
      'Menoja ei poistettu - voit poistaa vain itse lisäämiäsi menoja.'
    );
    expect(describeUnchangedExpenses('update', 1, 0)).toBe(
      'Menoa ei muutettu - voit muokata vain itse lisäämiäsi menoja.'
    );
  });

  it('says how many changed when only some did', () => {
    expect(describeUnchangedExpenses('move', 5, 3)).toBe(
      '3/5 menoa siirrettiin - muiden lisäämiä menoja voi siirtää vain niiden lisääjä.'
    );
  });
});

describe('formatAmountInput', () => {
  it('writes an amount the way it is typed, which parseAmountInput reads back', () => {
    expect(formatAmountInput(12.5)).toBe('12,50');
    expect(formatAmountInput(1234.5)).toBe('1234,50');
    expect(parseAmountInput(formatAmountInput(1234.5))).toBe(1234.5);
  });
});
