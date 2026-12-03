import {
  archivedRowLabel,
  categoryDisplayName,
  decorateWithOwnerNames,
  describeCategoryError,
  foreignOwnerIds,
  isCategoryArchived,
  isExpenseVisibleForArchiving,
  type Category,
} from '@/lib/categories';

function makeCategory(overrides: Partial<Category>): Category {
  return {
    id: 'cat-1',
    user_id: 'me',
    parent_id: null,
    name: 'Koti',
    created_at: '2026-01-01T00:00:00Z',
    archived_at: null,
    archived_from: null,
    ...overrides,
  };
}

describe('categoryDisplayName', () => {
  it('leaves the caller\'s own category name unchanged', () => {
    const category = makeCategory({ user_id: 'me' });
    expect(categoryDisplayName(category, 'me', new Map([['me', 'Minä']]))).toBe('Koti');
  });

  it('suffixes a category shared by someone else with their name', () => {
    const category = makeCategory({ user_id: 'them' });
    const ownerNames = new Map([['them', 'Testi']]);
    expect(categoryDisplayName(category, 'me', ownerNames)).toBe('Koti (Testi)');
  });

  it('falls back to the plain name when the owner has no known display name', () => {
    const category = makeCategory({ user_id: 'them' });
    expect(categoryDisplayName(category, 'me', new Map())).toBe('Koti');
  });
});

describe('foreignOwnerIds', () => {
  it('returns the distinct owners other than the caller', () => {
    const categories = [
      makeCategory({ id: 'a', user_id: 'me' }),
      makeCategory({ id: 'b', user_id: 'them' }),
      makeCategory({ id: 'c', user_id: 'them' }),
      makeCategory({ id: 'd', user_id: 'someone-else' }),
    ];
    expect(foreignOwnerIds(categories, 'me').sort()).toEqual(['someone-else', 'them']);
  });
});

describe('decorateWithOwnerNames', () => {
  it('only renames categories owned by someone else', () => {
    const categories = [
      makeCategory({ id: 'a', user_id: 'me', name: 'Koti' }),
      makeCategory({ id: 'b', user_id: 'them', name: 'Koti' }),
    ];
    const decorated = decorateWithOwnerNames(categories, 'me', new Map([['them', 'Testi']]));
    expect(decorated.map((c) => c.name)).toEqual(['Koti', 'Koti (Testi)']);
  });
});

describe('isCategoryArchived', () => {
  it('is false for an active category', () => {
    expect(isCategoryArchived(makeCategory({ archived_at: null }))).toBe(false);
  });

  it('is true once archived_at is set, regardless of archived_from', () => {
    expect(isCategoryArchived(makeCategory({ archived_at: '2026-06-01T00:00:00Z' }))).toBe(true);
  });

  it('is false (not a false positive) when the column is simply absent from the response', () => {
    expect(isCategoryArchived({ archived_at: undefined } as unknown as Category)).toBe(false);
  });
});

describe('isExpenseVisibleForArchiving', () => {
  it('is always visible for an active category', () => {
    const category = makeCategory({ archived_at: null });
    expect(isExpenseVisibleForArchiving(category, '2026-01-01')).toBe(true);
    expect(isExpenseVisibleForArchiving(category, '2099-01-01')).toBe(true);
  });

  it('is never visible once the entire history is archived', () => {
    const category = makeCategory({ archived_at: '2026-06-01T00:00:00Z', archived_from: null });
    expect(isExpenseVisibleForArchiving(category, '2020-01-01')).toBe(false);
    expect(isExpenseVisibleForArchiving(category, '2099-01-01')).toBe(false);
  });

  it('is visible only before the cutoff when archived from a date', () => {
    const category = makeCategory({ archived_at: '2026-06-01T00:00:00Z', archived_from: '2026-06-01' });
    expect(isExpenseVisibleForArchiving(category, '2026-05-31')).toBe(true);
    expect(isExpenseVisibleForArchiving(category, '2026-06-01')).toBe(false);
    expect(isExpenseVisibleForArchiving(category, '2026-06-02')).toBe(false);
  });
});

describe('describeCategoryError', () => {
  it('explains a duplicate top-level category name', () => {
    expect(describeCategoryError({ code: '23505', message: 'duplicate key value' }, false)).toBe(
      'Sinulla on jo luokka tällä nimellä.'
    );
  });

  it('explains a duplicate subcategory name', () => {
    expect(describeCategoryError({ code: '23505', message: 'duplicate key value' }, true)).toBe(
      'Tällä yläluokalla on jo samanniminen alaluokka.'
    );
  });

  it('passes through any other error message unchanged', () => {
    expect(describeCategoryError({ code: '42501', message: 'permission denied' }, false)).toBe(
      'permission denied'
    );
  });
});

describe('archivedRowLabel', () => {
  const parent = makeCategory({ id: 'koti', name: 'KOTI' });
  const child = makeCategory({ id: 'ruoka', name: 'Ruoka', parent_id: 'koti' });

  it('is just the name for a top-level category', () => {
    expect(archivedRowLabel(parent, [parent, child])).toBe('KOTI');
  });

  it('prefixes a subcategory with its parent, archived or not', () => {
    expect(archivedRowLabel(child, [parent, child])).toBe('KOTI › Ruoka');
    const archivedParent = { ...parent, archived_at: '2026-02-01T00:00:00Z' };
    expect(archivedRowLabel(child, [archivedParent, child])).toBe('KOTI › Ruoka');
  });

  it('falls back to the name when the parent is not in the list', () => {
    expect(archivedRowLabel(child, [child])).toBe('Ruoka');
  });
});
