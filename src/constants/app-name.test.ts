/// <reference types="node" />
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..', '..');

it('identifies the app as Menoluotsi in app.json', () => {
  const { expo } = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
  expect(expo.name).toBe('Menoluotsi');
  expect(expo.slug).toBe('menoluotsi');
  expect(expo.scheme).toBe('menoluotsi');
  expect(expo.android.package).toBe('fi.menoluotsi.app');
});

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? files(full) : [full];
  });
}

it('no longer mentions the old name in app or edge function code', () => {
  const hits = [
    ...files(path.join(ROOT, 'src')),
    ...files(path.join(ROOT, 'supabase', 'functions')),
  ]
    .filter((file) => file !== __filename)
    .filter((file) => /kuittikamu|kuittisovellus/i.test(fs.readFileSync(file, 'utf8')))
    .map((file) => path.relative(ROOT, file));
  expect(hits).toEqual([]);
});
