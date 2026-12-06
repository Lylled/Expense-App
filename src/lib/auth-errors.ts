const KNOWN_MESSAGES: Record<string, string> = {
  'Invalid login credentials': 'Väärä sähköposti tai salasana.',
  'User already registered': 'Tällä sähköpostilla on jo tili.',
  'Email not confirmed': 'Vahvista sähköpostisi ensin kirjautumislinkistä.',
  'Password should be at least 6 characters.': 'Salasanan tulee olla vähintään 6 merkkiä pitkä.',
  'Password should be at least 8 characters.': 'Salasanan tulee olla vähintään 8 merkkiä pitkä.',
  // Supabase Auth's own leaked-password check (Dashboard -> Authentication
  // -> Email, "Prevent use of leaked passwords"); the app checks first, so
  // this only shows when its own check couldn't reach the service.
  'Password is known to be weak and easy to guess, please choose a different one.':
    'Tämä salasana on esiintynyt tietovuodoissa tai on liian helppo arvata – valitse toinen salasana.',
  // "Require current password when updating" - missing or wrong.
  'Current password required when setting new password.': 'Nykyinen salasana on väärin.',
  'Unable to validate email address: invalid format': 'Sähköpostiosoite ei ole kelvollinen.',
  'New password should be different from the old password.':
    'Uuden salasanan tulee olla eri kuin vanha salasana.',
  'Email rate limit exceeded': 'Liian monta yritystä. Yritä hetken kuluttua uudelleen.',
  'For security purposes, you can only request this after some time.':
    'Liian monta yritystä. Yritä hetken kuluttua uudelleen.',
};

export function translateAuthError(message: string): string {
  return KNOWN_MESSAGES[message] ?? message;
}
