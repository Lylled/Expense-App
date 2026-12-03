import { hasPasswordLogin, MIN_PASSWORD_LENGTH, validateNewPassword } from '@/lib/password-rules';

describe('validateNewPassword', () => {
  it('accepts a long enough password typed the same twice', () => {
    expect(validateNewPassword('hyvä-salasana', 'hyvä-salasana')).toBeNull();
  });

  it(`requires at least ${MIN_PASSWORD_LENGTH} characters`, () => {
    expect(validateNewPassword('lyhyt', 'lyhyt')).toBe(`Salasanan tulee olla vähintään ${MIN_PASSWORD_LENGTH} merkkiä pitkä.`);
  });

  it('requires the confirmation to match', () => {
    expect(validateNewPassword('hyvä-salasana', 'hyvä-salasanA')).toBe('Salasanat eivät täsmää.');
  });
});

describe('hasPasswordLogin', () => {
  it('is true for an email/password account', () => {
    expect(hasPasswordLogin({ app_metadata: { provider: 'email', providers: ['email'] } })).toBe(true);
  });

  it('is false for an account created with Google only', () => {
    expect(hasPasswordLogin({ app_metadata: { provider: 'google', providers: ['google'] } })).toBe(false);
  });

  it('is true for a Google account that has also set a password', () => {
    expect(hasPasswordLogin({ app_metadata: { provider: 'google', providers: ['google', 'email'] } })).toBe(true);
  });

  it('falls back to the primary provider when the list is missing', () => {
    expect(hasPasswordLogin({ app_metadata: { provider: 'email' } })).toBe(true);
    expect(hasPasswordLogin({ app_metadata: {} })).toBe(false);
  });
});
