import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { supabase } from '@/lib/supabase';

// Required once per app for WebBrowser's auth-session flow to resolve
// correctly on web (a no-op on native).
WebBrowser.maybeCompleteAuthSession();

// Doesn't need to be a real registered screen - WebBrowser.openAuthSessionAsync
// intercepts the browser's redirect to this URL itself and resolves with it,
// rather than it reaching expo-router's own navigation.
const GOOGLE_REDIRECT_URL = Linking.createURL('auth-callback');

/** Signs in (creating the account on first use) with Google via Supabase's
 * OAuth provider: opens Google's consent screen in an in-app browser, then
 * exchanges the `code` it redirects back with for a session - the same
 * PKCE code-exchange password recovery uses, just arriving from a browser
 * tab instead of an email link. Requires the Google provider to be
 * configured in the Supabase dashboard; see the project README. */
export async function signInWithGoogle(): Promise<{ error: string | null }> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: GOOGLE_REDIRECT_URL, skipBrowserRedirect: true },
  });
  if (error || !data.url) {
    return { error: error?.message ?? 'Googlella kirjautuminen epäonnistui.' };
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, GOOGLE_REDIRECT_URL);
  // The user closing the browser themselves isn't an error to show them.
  if (result.type === 'cancel' || result.type === 'dismiss') return { error: null };
  if (result.type !== 'success') return { error: 'Googlella kirjautuminen epäonnistui.' };

  const code = Linking.parse(result.url).queryParams?.code;
  if (!code || typeof code !== 'string') {
    return { error: 'Googlella kirjautuminen epäonnistui.' };
  }

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  return { error: exchangeError?.message ?? null };
}
