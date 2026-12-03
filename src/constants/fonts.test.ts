/// <reference types="node" />
import fs from 'fs';
import path from 'path';

import { FontFamily, TextFieldStyle } from './theme';

const ROOT = path.join(__dirname, '..', '..');

it('has a bundled font file for every FontFamily entry', () => {
  for (const family of Object.values(FontFamily)) {
    expect(fs.existsSync(path.join(ROOT, 'assets', 'fonts', `${family}.ttf`))).toBe(true);
  }
});

it('registers exactly those fonts with the expo-font config plugin', () => {
  const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
  const entry = appJson.expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-font');
  expect(entry).toBeDefined();
  const expected = Object.values(FontFamily).map((family) => `./assets/fonts/${family}.ttf`);
  expect([...entry[1].fonts].sort()).toEqual([...expected].sort());
});

// On Android a custom fontFamily plus fontWeight can silently fall back to
// the system font, so styles pick a weight via the FontFamily entry instead.
it('sets no fontWeight anywhere in src', () => {
  const files = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return files(full);
      return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
    });
  const hits = files(path.join(ROOT, 'src'))
    .filter((file) => /fontWeight\s*[:=]/.test(fs.readFileSync(file, 'utf8')))
    .map((file) => path.relative(ROOT, file));
  expect(hits).toEqual([]);
});

it('uses Figtree in text inputs', () => {
  expect(TextFieldStyle.fontFamily).toBe(FontFamily.medium);
});

it('sets a Figtree family on every chart text', () => {
  const source = fs.readFileSync(
    path.join(ROOT, 'src', 'components', 'chat', 'chart-view.tsx'),
    'utf8',
  );
  const svgTexts = source.match(/<SvgText[\s\S]*?>/g) ?? [];
  expect(svgTexts.length).toBeGreaterThan(0);
  for (const tag of svgTexts) expect(tag).toMatch(/fontFamily=/);
  expect(source).toMatch(/pieLegendLabel: \{[^}]*fontFamily/);
});
