// The web build's site navigation: the six top-level sections, and which
// section (and parent page) every other route belongs to - used for the
// header's active link and the breadcrumb on pages opened on top of a tab.

export type SiteSectionKey = 'index' | 'expenses' | 'categories' | 'summary' | 'chat' | 'settings';

export type SiteLink = { label: string; href: string };

export const SITE_SECTIONS: readonly (SiteLink & { key: SiteSectionKey })[] = [
  { key: 'index', label: 'Etusivu', href: '/' },
  { key: 'expenses', label: 'Menot', href: '/expenses' },
  { key: 'categories', label: 'Luokat', href: '/categories' },
  { key: 'summary', label: 'Koosteet', href: '/summary' },
  { key: 'chat', label: 'Assistentti', href: '/chat' },
  { key: 'settings', label: 'Asetukset', href: '/settings' },
];

// Routes outside the tabs, by the section they're opened from.
const SECTION_OF_PAGE: Record<string, SiteSectionKey> = {
  '/receipt-scan': 'index',
  '/category-expenses': 'categories',
  '/budgets': 'summary',
  '/feedback': 'settings',
};

// A page linked from another page rather than straight from its section.
const PARENT_OVERRIDES: Record<string, SiteLink> = {
  '/settings-security-info': { label: 'Tietoja', href: '/settings-about' },
};

export function siteSectionFor(pathname: string): SiteSectionKey {
  const tab = SITE_SECTIONS.find((section) => section.href === pathname);
  if (tab) return tab.key;
  if (SECTION_OF_PAGE[pathname]) return SECTION_OF_PAGE[pathname];
  if (pathname.startsWith('/settings-')) return 'settings';
  return 'index';
}

export function parentForPage(pathname: string): SiteLink {
  if (PARENT_OVERRIDES[pathname]) return PARENT_OVERRIDES[pathname];
  const section = SITE_SECTIONS.find((s) => s.key === siteSectionFor(pathname))!;
  return { label: section.label, href: section.href };
}

// Browser tab titles for the web build ("Menot – Menoluotsi"), so tabs,
// history and screen readers can tell the pages apart.
const PAGE_TITLES: Record<string, string> = {
  '/login': 'Kirjaudu sisään',
  '/register': 'Rekisteröidy',
  '/forgot-password': 'Unohtunut salasana',
  '/reset-password': 'Uusi salasana',
  '/receipt-scan': 'Skannaa kuitti',
  '/category-expenses': 'Luokan menot',
  '/budgets': 'Budjetit',
  '/feedback': 'Anna palautetta',
  '/settings-profile': 'Profiili',
  '/settings-theme': 'Teema',
  '/settings-receipts': 'Kuittikuvat',
  '/settings-security': 'Lukitus',
  '/settings-about': 'Tietoja',
  '/settings-security-info': 'Tietoturva',
};

export function pageTitleFor(pathname: string): string {
  const name = PAGE_TITLES[pathname] ?? SITE_SECTIONS.find((s) => s.href === pathname)?.label;
  return name ? `${name} – Menoluotsi` : 'Menoluotsi';
}
