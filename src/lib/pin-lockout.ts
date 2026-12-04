// How the app lock slows down PIN guessing. A 4-6 digit PIN has at most a
// million values, so the number of tries - not the PIN itself - is what
// keeps someone holding the phone from simply working through them. Pure
// (no storage, no clock) so it can be unit-tested; app-lock.ts applies it.

/** Wrong PINs allowed in a row before any waiting - room for typos. */
export const FREE_PIN_ATTEMPTS = 5;

const FIRST_LOCKOUT_MS = 30_000;
const MAX_LOCKOUT_MS = 60 * 60_000;

/** How long to refuse PIN entry after `failedAttempts` wrong PINs in a row:
 * nothing for the first few, then 30 s, doubling with each further wrong
 * PIN, capped at an hour. */
export function pinLockoutMs(failedAttempts: number): number {
  if (failedAttempts < FREE_PIN_ATTEMPTS) return 0;
  const doublings = failedAttempts - FREE_PIN_ATTEMPTS;
  // Capped before exponentiating so a huge count can't overflow to Infinity.
  return Math.min(FIRST_LOCKOUT_MS * 2 ** Math.min(doublings, 20), MAX_LOCKOUT_MS);
}

/** The lock screen's message while PIN entry is refused until `lockedUntil`. */
export function pinLockoutMessage(lockedUntil: number, now: number): string {
  const remainingMs = Math.max(lockedUntil - now, 0);
  const wait =
    remainingMs < 60_000
      ? `${Math.max(Math.ceil(remainingMs / 1000), 1)} sekunnin`
      : `${Math.ceil(remainingMs / 60_000)} minuutin`;
  return `Liian monta väärää yritystä. Yritä uudelleen ${wait} kuluttua.`;
}

/** Rejects the PINs tried first: one digit repeated (0000) or a straight
 * run up or down (1234, 9876). Null if the PIN is acceptable. */
export function describeWeakPin(pin: string): string | null {
  const digits = pin.split('').map(Number);
  const steps = digits.slice(1).map((digit, i) => digit - digits[i]);
  const isRepeated = steps.every((step) => step === 0);
  const isRun = steps.every((step) => step === 1) || steps.every((step) => step === -1);
  return isRepeated || isRun ? 'PIN-koodi on liian helppo arvata - vältä toistuvia ja peräkkäisiä numeroita.' : null;
}
