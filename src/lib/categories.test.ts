import {
  categoryDisplayName,
  decorateWithOwnerNames,
  describeCategoryError,
  foreignOwnerIds,
  type Category,
} from '@/lib/categories';

function makeCategory(overrides: Partial<Category>): Category {
  return {
    id: 'cat-1',
    user_id: 'me',
    parent_id: null,
    name: 'Koti',
    created_at: '2026-01-01T00:00:00Z',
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
