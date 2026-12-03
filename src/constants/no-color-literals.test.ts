/// <reference types="node" />
import fs from 'fs';
import path from 'path';

// Every color must come from the tokens in theme.ts, so the palette can be
// changed in one place and dark mode gets its own values. Translucent black
// scrims (rgba(0, 0, 0, x)) behind modals are the one allowed literal.
const SRC = path.join(__dirname, '..');
const ALLOWED_FILES = new Set([path.join(SRC, 'constants', 'theme.ts')]);
const HEX = /#[0-9a-fA-F]{3,8}\b/;
const NAMED = /(['"])(white|black)\1/;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    if (!/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) return [];
    return ALLOWED_FILES.has(full) ? [] : [full];
  });
}

it('has no color literals outside theme.ts', () => {
  const hits = sourceFiles(SRC).flatMap((file) =>
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map((line, i) => ({ line, i }))
      .filter(({ line }) => HEX.test(line) || NAMED.test(line))
      .map(({ line, i }) => `${path.relative(SRC, file)}:${i + 1}: ${line.trim()}`),
  );
  expect(hits).toEqual([]);
});
