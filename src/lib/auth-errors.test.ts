import { translateAuthError } from '@/lib/auth-errors';

describe('translateAuthError', () => {
  it.each([
    ['Invalid login credentials', 'Väärä sähköposti tai salasana.'],
    ['Password should be at least 8 characters.', 'Salasanan tulee olla vähintään 8 merkkiä pitkä.'],
    [
      'Password is known to be weak and easy to guess, please choose a different one.',
      'Tämä salasana on esiintynyt tietovuodoissa tai on liian helppo arvata - valitse toinen salasana.',
    ],
    ['Current password required when setting new password.', 'Nykyinen salasana on väärin.'],
  ])('translates %j', (message, finnish) => {
    expect(translateAuthError(message)).toBe(finnish);
  });

  it('passes an unknown message through unchanged', () => {
    expect(translateAuthError('Something new')).toBe('Something new');
  });
});
