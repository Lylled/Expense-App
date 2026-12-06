import { checkPasswordBreached } from '@/lib/password-breach';

// For new passwords (registration, reset, change). Supabase Auth's own
// minimum is lower; raise it in the dashboard too (Authentication ->
// Providers -> Email) so the API can't be used to get around this.
export const MIN_PASSWORD_LENGTH = 8;

/** The checks a new password must pass before it's even sent anywhere.
 * Returns a message to show, or null if it's fine. */
export function validateNewPassword(password: string, confirmation: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Salasanan tulee olla vähintään ${MIN_PASSWORD_LENGTH} merkkiä pitkä.`;
  }
  if (password !== confirmation) return 'Salasanat eivät täsmää.';
  return null;
}

/** validateNewPassword, then the Have I Been Pwned check - everything a new
 * password goes through, in the one place all three password forms use.
 * The breach check never blocks when the service can't be reached. */
export async function checkNewPassword(password: string, confirmation: string): Promise<string | null> {
  const invalid = validateNewPassword(password, confirmation);
  if (invalid) return invalid;

  const breach = await checkPasswordBreached(password);
  if (breach.status === 'checked' && breach.breached) {
    return `Tämä salasana on esiintynyt tietovuodoissa (${breach.count} kertaa) – valitse toinen salasana.`;
  }
  return null;
}

type UserWithProviders = { app_metadata: { provider?: string; providers?: string[] } };

/** Whether the account can sign in with a password at all - one created with
 * Google has none, so there's no current password to check or change. */
export function hasPasswordLogin(user: UserWithProviders): boolean {
  const providers = user.app_metadata.providers ?? (user.app_metadata.provider ? [user.app_metadata.provider] : []);
  return providers.includes('email');
}
