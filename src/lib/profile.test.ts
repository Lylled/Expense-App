import { MAX_DISPLAY_NAME_LENGTH, validateDisplayName } from '@/lib/profile';

describe('validateDisplayName', () => {
  it('trims the name it saves', () => {
    expect(validateDisplayName('  Liisa  ')).toEqual({ name: 'Liisa' });
  });

  it('refuses an empty name', () => {
    expect(validateDisplayName('   ')).toEqual({ error: 'Anna nimi.' });
  });

  it(`allows exactly ${MAX_DISPLAY_NAME_LENGTH} characters and no more`, () => {
    expect(validateDisplayName('x'.repeat(MAX_DISPLAY_NAME_LENGTH))).toEqual({ name: 'x'.repeat(MAX_DISPLAY_NAME_LENGTH) });
    expect(validateDisplayName('x'.repeat(MAX_DISPLAY_NAME_LENGTH + 1))).toEqual({
      error: `Nimi saa olla enintään ${MAX_DISPLAY_NAME_LENGTH} merkkiä.`,
    });
  });
});
