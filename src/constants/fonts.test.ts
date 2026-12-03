/// <reference types="node" />
import fs from 'fs';
import path from 'path';

import { FontFamily } from './theme';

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

// On Android a custom fontFamily plus fontWeight can fall back to the system
// font, so ThemedText picks weight via the family name only.
it('sets no fontWeight in ThemedText', () => {
  const source = fs.readFileSync(path.join(ROOT, 'src', 'components', 'themed-text.tsx'), 'utf8');
  expect(source).not.toMatch(/fontWeight/);
});
