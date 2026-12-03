import { dedupeHistory, normalizeParsedReceipt } from '@/lib/receipt-scan';

describe('normalizeParsedReceipt', () => {
  it('passes a well-formed response through', () => {
    expect(
      normalizeParsedReceipt({
        storeName: 'K-Market',
        date: '01.12.2026',
        items: [{ name: 'Maito', price: 1.29, suggestedCategoryId: 'cat-1' }],
        total: 1.29,
      })
    ).toEqual({
      storeName: 'K-Market',
      date: '01.12.2026',
      items: [{ name: 'Maito', price: 1.29, suggestedCategoryId: 'cat-1' }],
      total: 1.29,
    });
  });

  it('reads a price sent as text, with a comma or a period', () => {
    const result = normalizeParsedReceipt({ items: [{ name: 'Leipä', price: '2,49' }, { name: 'Voi', price: '3.10' }] });
    expect(result?.items.map((item) => item.price)).toEqual([2.49, 3.1]);
  });

  it('keeps a row whose price is missing or unreadable, with no price, for the user to fill in', () => {
    const result = normalizeParsedReceipt({ items: [{ name: 'Kahvi' }, { name: 'Tee', price: 'abc' }] });
    expect(result?.items).toEqual([
      { name: 'Kahvi', price: null, suggestedCategoryId: null },
      { name: 'Tee', price: null, suggestedCategoryId: null },
    ]);
  });

  it('drops rows that are not objects, and names a row with no name', () => {
    const result = normalizeParsedReceipt({ items: [null, 'teksti', { price: 5 }] });
    expect(result?.items).toEqual([{ name: 'Tuote', price: 5, suggestedCategoryId: null }]);
  });

  it('treats wrongly typed optional fields as missing', () => {
    expect(normalizeParsedReceipt({ storeName: 42, date: false, items: [], total: 'paljon' })).toEqual({
      storeName: null,
      date: null,
      items: [],
      total: null,
    });
  });

  it('rejects a response with no item list at all', () => {
    expect(normalizeParsedReceipt(null)).toBeNull();
    expect(normalizeParsedReceipt({ error: 'x' })).toBeNull();
    expect(normalizeParsedReceipt({ items: 'ei lista' })).toBeNull();
  });
});

describe('dedupeHistory', () => {
  it('keeps the most recent category per product, ignoring case and blanks', () => {
    expect(
      dedupeHistory([
        { description: 'Maito', category_id: 'uusi' },
        { description: 'maito', category_id: 'vanha' },
        { description: '  ', category_id: 'x' },
        { description: null, category_id: 'y' },
      ])
    ).toEqual([{ description: 'Maito', categoryId: 'uusi' }]);
  });
});
