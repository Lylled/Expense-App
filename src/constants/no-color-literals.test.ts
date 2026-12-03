/// <reference types="node" />
import fs from 'fs';
import path from 'path';

// Every color must come from the tokens in theme.ts, so the palette can be
// changed in one place and dark mode gets its own values. Translucent black
// scrims (rgba(0, 0, 0, x)) behind modals are the one allowed literal.
const SRC = path.join(__dirname, '..');
const ALLOWED_FILES = new Set([path.join(SRC, 'constants', 'theme.ts')]);

const QUOTED_HEX = /(['"`])#[0-9a-fA-F]{3,8}\1/;
const NON_BLACK_RGB = /rgba?\((?!\s*0\s*,\s*0\s*,\s*0\s*,)/;
const HSL = /hsla?\(/;
const NAMED = /(['"])(white|black|red|green|blue|gray|grey|yellow|orange|purple)\1/;

function hasColorLiteral(line: string): boolean {
  return [QUOTED_HEX, NON_BLACK_RGB, HSL, NAMED].some((pattern) => pattern.test(line));
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    if (!/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) return [];
    return ALLOWED_FILES.has(full) ? [] : [full];
  });
}

describe('hasColorLiteral', () => {
  it.each([
    "color: '#208AEF',",
    'placeholderTextColor="#8A8A8E"',
    "backgroundColor: 'rgba(32, 138, 239, 0.5)',",
    "color: 'hsl(210, 80%, 50%)',",
    "color: 'red',",
    "<ActivityIndicator color='white' />",
  ])('flags %s', (line) => {
    expect(hasColorLiteral(line)).toBe(true);
  });

  it.each([
    "backgroundColor: 'rgba(0, 0, 0, 0.4)',",
    '// Fixed in #123 and #45',
    'backgroundColor: theme.primary,',
  ])('allows %s', (line) => {
    expect(hasColorLiteral(line)).toBe(false);
  });
});

it('has no color literals outside theme.ts', () => {
  const hits = sourceFiles(SRC).flatMap((file) =>
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map((line, i) => ({ line, i }))
      .filter(({ line }) => hasColorLiteral(line))
      .map(({ line, i }) => `${path.relative(SRC, file)}:${i + 1}: ${line.trim()}`),
  );
  expect(hits).toEqual([]);
});
