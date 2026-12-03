import { contrastRatio } from '@/lib/color-contrast';

import { ChartPalette, Colors } from './theme';

// WCAG AA: 4.5:1 for body text, 3:1 for large text and UI glyphs.
const BODY = 4.5;
const UI = 3;

describe.each(['light', 'dark'] as const)('%s palette', (scheme) => {
  const c = Colors[scheme] as Record<string, string>;
  const pairs: [string, string, number][] = [
    ['text', 'background', BODY],
    ['text', 'surface', BODY],
    ['textSecondary', 'background', BODY],
    ['textSecondary', 'surface', BODY],
    ['textSecondary', 'backgroundElement', BODY],
    ['textSecondary', 'backgroundSelected', BODY],
    ['textTertiary', 'inputBackground', UI],
    ['textTertiary', 'backgroundElement', UI],
    ['onPrimary', 'primary', BODY],
    ['onDanger', 'danger', BODY],
    ['primary', 'background', UI],
    ['primary', 'primarySoft', BODY],
    ['danger', 'surface', BODY],
    ['success', 'successSoft', BODY],
    ['warning', 'warningSoft', BODY],
  ];

  it.each(pairs)('%s on %s meets %d:1', (fg, bg, min) => {
    expect(c[fg]).toBeDefined();
    expect(c[bg]).toBeDefined();
    expect(contrastRatio(c[fg], c[bg])).toBeGreaterThanOrEqual(min);
  });

  it('has six distinct chart colors readable on surface', () => {
    const palette = ChartPalette[scheme];
    expect(palette).toHaveLength(6);
    expect(new Set(palette).size).toBe(6);
    for (const color of palette) {
      expect(contrastRatio(color, c.surface)).toBeGreaterThanOrEqual(UI);
    }
  });
});

it('defines the same tokens for light and dark', () => {
  expect(Object.keys(Colors.light).sort()).toEqual(Object.keys(Colors.dark).sort());
});
