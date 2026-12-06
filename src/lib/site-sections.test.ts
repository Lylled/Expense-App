import { SITE_SECTIONS, parentForPage, siteSectionFor } from './site-sections';

describe('siteSectionFor', () => {
  it.each([
    ['/', 'index'],
    // Opened from Etusivu's main button (and from Menot), so it sits under Etusivu.
    ['/receipt-scan', 'index'],
    ['/expenses', 'expenses'],
    ['/categories', 'categories'],
    ['/category-expenses', 'categories'],
    ['/summary', 'summary'],
    ['/budgets', 'summary'],
    ['/chat', 'chat'],
    ['/settings', 'settings'],
    ['/settings-profile', 'settings'],
    ['/settings-security-info', 'settings'],
    ['/feedback', 'settings'],
  ])('puts %s under %s', (pathname, section) => {
    expect(siteSectionFor(pathname)).toBe(section);
  });

  it('falls back to Etusivu for an unknown path', () => {
    expect(siteSectionFor('/something-else')).toBe('index');
  });
});

describe('parentForPage', () => {
  it('is the section page for a page opened on top of it', () => {
    expect(parentForPage('/settings-profile')).toEqual({ label: 'Asetukset', href: '/settings' });
    expect(parentForPage('/budgets')).toEqual({ label: 'Koosteet', href: '/summary' });
  });

  it('is Tietoja for the security info page linked from it', () => {
    expect(parentForPage('/settings-security-info')).toEqual({
      label: 'Tietoja',
      href: '/settings-about',
    });
  });
});

it('lists the six sections in navigation order', () => {
  expect(SITE_SECTIONS.map((section) => section.label)).toEqual([
    'Etusivu',
    'Menot',
    'Luokat',
    'Koosteet',
    'Assistentti',
    'Asetukset',
  ]);
});
