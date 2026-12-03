import { normalizeInviteEmail } from '@/lib/category-invites';

describe('normalizeInviteEmail', () => {
  it('lowercases and trims, matching the email Supabase Auth puts in the JWT', () => {
    expect(normalizeInviteEmail('  Matti.Meikalainen@Esimerkki.FI ')).toBe('matti.meikalainen@esimerkki.fi');
  });

  it.each(['', '   ', 'matti', 'matti@', '@esimerkki.fi', 'matti@esimerkki', 'ma tti@esimerkki.fi', 'a@b@c.fi'])(
    'rejects something that is not an email address: %j',
    (value) => {
      expect(normalizeInviteEmail(value)).toBeNull();
    }
  );
});
