import {
  invitesAddressedTo,
  normalizeInviteEmail,
  sharedWithByCategory,
  type CategoryInvite,
} from '@/lib/category-invites';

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

function makeInvite(overrides: Partial<CategoryInvite>): CategoryInvite {
  return {
    id: 'inv',
    category_id: 'koti',
    inviter_id: 'me',
    invited_email: 'kumppani@example.com',
    invited_user_id: null,
    status: 'pending',
    created_at: '2026-12-01T00:00:00Z',
    responded_at: null,
    last_emailed_at: null,
    ...overrides,
  };
}

describe('invitesAddressedTo', () => {
  it('matches the email case-insensitively, as the database policies do', () => {
    const invite = makeInvite({ invited_email: 'Liisa@Example.com', inviter_id: 'someone' });
    expect(invitesAddressedTo([invite], 'liisa@example.com')).toEqual([invite]);
  });

  it('leaves out invites to anyone else, and everything when there is no email', () => {
    const invite = makeInvite({ invited_email: 'toinen@example.com' });
    expect(invitesAddressedTo([invite], 'liisa@example.com')).toEqual([]);
    expect(invitesAddressedTo([invite], undefined)).toEqual([]);
  });
});

describe('sharedWithByCategory', () => {
  it("lists the caller's own accepted invites per category, by member name or else email", () => {
    const accepted = [
      makeInvite({ id: '1', category_id: 'koti', invited_user_id: 'u1', status: 'accepted' }),
      makeInvite({ id: '2', category_id: 'koti', invited_user_id: 'u2', invited_email: 'b@example.com', status: 'accepted' }),
      makeInvite({ id: '3', category_id: 'auto', inviter_id: 'someone-else', status: 'accepted' }),
    ];
    const names = new Map([['u1', 'Matti']]);
    expect(sharedWithByCategory(accepted, 'me', names)).toEqual(new Map([['koti', ['Matti', 'b@example.com']]]));
  });
});
