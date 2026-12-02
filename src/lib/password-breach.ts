import * as Crypto from 'expo-crypto';

export type PasswordBreachResult =
  | { status: 'checked'; breached: boolean; count: number }
  | { status: 'unavailable' };

// Have I Been Pwned's k-anonymity range API: only the first 5 hex characters
// of the SHA-1 hash are ever sent, never the password or its full hash.
const RANGE_API_URL = 'https://api.pwnedpasswords.com/range/';

export async function checkPasswordBreached(password: string): Promise<PasswordBreachResult> {
  try {
    const hash = (
      await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA1, password)
    ).toUpperCase();
    const prefix = hash.slice(0, 5);
    const suffix = hash.slice(5);

    const response = await fetch(`${RANGE_API_URL}${prefix}`, {
      headers: { 'Add-Padding': 'true' },
    });
    if (!response.ok) return { status: 'unavailable' };

    const body = await response.text();
    for (const line of body.split('\n')) {
      const [lineSuffix, countText] = line.trim().split(':');
      if (lineSuffix === suffix) {
        return { status: 'checked', breached: true, count: Number(countText) || 0 };
      }
    }
    return { status: 'checked', breached: false, count: 0 };
  } catch {
    // Offline, API down, etc. - never block the user's actual task over this.
    return { status: 'unavailable' };
  }
}
