import { translateAuthError } from '@/lib/auth-errors';
import { describeFunctionError } from '@/lib/edge-functions';
import { supabase } from '@/lib/supabase';

/** Permanently deletes the signed-in user's account (delete-account edge
 * function - only the service role can remove an auth user). An account
 * with a password must give it again first, as for a password change: a
 * session alone - say, an unlocked phone - shouldn't be enough to wipe
 * everything. Returns a message to show, or null once the account is gone. */
export async function deleteMyAccount(reauth: { email: string; password: string } | null): Promise<string | null> {
  if (reauth) {
    const { error: reauthError } = await supabase.auth.signInWithPassword(reauth);
    if (reauthError) return 'Salasana on väärin.';
  }
  const { error } = await supabase.functions.invoke('delete-account');
  return error ? describeFunctionError(error) : null;
}

/** Changes the password after re-checking the current one: a session alone
 * (say, on an unlocked phone left on a table) shouldn't be enough to lock
 * the real owner out of their account. The current password is also sent
 * with the update itself: with Supabase Auth's "Require current password
 * when updating" on, the server refuses an update without it (a password
 * reset from a recovery link is exempt, so completePasswordReset doesn't
 * need it). */
export async function changePassword(
  email: string,
  currentPassword: string,
  newPassword: string
): Promise<string | null> {
  const { error: reauthError } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
  if (reauthError) return 'Nykyinen salasana on väärin.';

  const { error } = await supabase.auth.updateUser({ password: newPassword, current_password: currentPassword });
  return error ? translateAuthError(error.message) : null;
}
