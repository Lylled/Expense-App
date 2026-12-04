import type { Database } from '@/lib/database.types';
import { describeFunctionError } from '@/lib/edge-functions';
import { supabase } from '@/lib/supabase';

export type CategoryInvite = Database['public']['Tables']['category_invites']['Row'];

/** Invites (at any status) sent for a category the caller owns - the share
 * modal's "shared with" list. */
export async function fetchInvitesForCategory(
  categoryId: string
): Promise<{ data: CategoryInvite[]; error: string | null }> {
  const { data, error } = await supabase
    .from('category_invites')
    .select('*')
    .eq('category_id', categoryId)
    .order('created_at', { ascending: true });
  return { data: data ?? [], error: error?.message ?? null };
}

/** Every accepted invite anywhere, for the signed-in user as either side -
 * used to know which top-level category ids are "shared" (for the badge)
 * and, combined with each invite's category_id, which ones were shared
 * with *me* specifically (as opposed to ones I sent). */
export async function fetchMyAcceptedInvites(): Promise<{
  data: CategoryInvite[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('category_invites')
    .select('*')
    .eq('status', 'accepted');
  return { data: data ?? [], error: error?.message ?? null };
}

/** Invites addressed to the signed-in user's own email that still need a
 * response - the accept/decline banner on Luokat. */
export async function fetchMyPendingInvites(): Promise<{
  data: CategoryInvite[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('category_invites')
    .select('*')
    .eq('status', 'pending');
  return { data: data ?? [], error: error?.message ?? null };
}

// Deliberately loose - the real check is whether mail arrives - but enough
// to catch a typo like a missing domain before an invite row is saved.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The form an invite's email is stored in: trimmed and lowercased, since
 * Supabase Auth lowercases the email it puts in the JWT that the invite
 * policies compare against. Null if it isn't an email address at all. */
export function normalizeInviteEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return EMAIL_PATTERN.test(email) ? email : null;
}

/** Invites someone else to a top-level category by email - a fresh invite,
 * or (upsert) re-sending one that was previously declined. Also triggers
 * the actual notification email (send-category-invite), separately from
 * the database write: a failure to send mail shouldn't look like the
 * invite itself failed, since the row - and the in-app pending-invite
 * banner it drives - already exists either way. */
export async function inviteToCategory(
  categoryId: string,
  inviterId: string,
  invitedEmail: string
): Promise<{ dbError: string | null; mailError: string | null }> {
  const email = normalizeInviteEmail(invitedEmail);
  if (!email) return { dbError: 'Anna kelvollinen sähköpostiosoite.', mailError: null };

  const { data, error } = await supabase
    .from('category_invites')
    .upsert(
      {
        category_id: categoryId,
        inviter_id: inviterId,
        invited_email: email,
        status: 'pending',
        invited_user_id: null,
        responded_at: null,
      },
      { onConflict: 'category_id,invited_email' }
    )
    .select('id')
    .single();

  if (error || !data) return { dbError: error?.message ?? 'Kutsun tallennus epäonnistui.', mailError: null };

  const { error: mailError } = await supabase.functions.invoke('send-category-invite', {
    body: { inviteId: data.id },
  });
  return { dbError: null, mailError: mailError ? await describeFunctionError(mailError) : null };
}

export async function respondToInvite(
  inviteId: string,
  userId: string,
  accept: boolean
): Promise<string | null> {
  const { error } = await supabase
    .from('category_invites')
    .update({
      status: accept ? 'accepted' : 'declined',
      invited_user_id: userId,
      responded_at: new Date().toISOString(),
    })
    .eq('id', inviteId);
  return error?.message ?? null;
}

export async function revokeInvite(inviteId: string): Promise<string | null> {
  const { error } = await supabase.from('category_invites').delete().eq('id', inviteId);
  return error?.message ?? null;
}

/** Pending invites addressed to `email` - case-insensitively, like the
 * database policies (an invite saved before emails were normalized can
 * differ in case from the lowercased email on the session). */
export function invitesAddressedTo(invites: CategoryInvite[], email: string | undefined): CategoryInvite[] {
  if (!email) return [];
  const target = email.toLowerCase();
  return invites.filter((invite) => invite.invited_email.toLowerCase() === target);
}

/** For each category the caller owns and has shared, who it's shared with:
 * each accepted member's display name, or the invited email until a name
 * is known. Only the caller's own invites - an invited member can't see
 * their fellow invitees' rows under RLS anyway. */
export function sharedWithByCategory(
  acceptedInvites: CategoryInvite[],
  userId: string,
  memberNames: Map<string, string>
): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const invite of acceptedInvites) {
    if (invite.inviter_id !== userId) continue;
    const name = (invite.invited_user_id && memberNames.get(invite.invited_user_id)) || invite.invited_email;
    result.set(invite.category_id, [...(result.get(invite.category_id) ?? []), name]);
  }
  return result;
}
