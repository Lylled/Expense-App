import { describeWeakPin, FREE_PIN_ATTEMPTS, pinLockoutMessage, pinLockoutMs } from '@/lib/pin-lockout';

describe('pinLockoutMs', () => {
  it('allows the first few wrong PINs without waiting', () => {
    for (let attempts = 0; attempts < FREE_PIN_ATTEMPTS; attempts += 1) {
      expect(pinLockoutMs(attempts)).toBe(0);
    }
  });

  it('starts at 30 seconds once the free attempts are used up', () => {
    expect(pinLockoutMs(FREE_PIN_ATTEMPTS)).toBe(30_000);
  });

  it('doubles with every further wrong PIN', () => {
    expect(pinLockoutMs(FREE_PIN_ATTEMPTS + 1)).toBe(60_000);
    expect(pinLockoutMs(FREE_PIN_ATTEMPTS + 2)).toBe(120_000);
  });

  it('never exceeds an hour', () => {
    expect(pinLockoutMs(FREE_PIN_ATTEMPTS + 50)).toBe(60 * 60_000);
  });

  it('makes guessing a 4-digit PIN impractical: 100 wrong tries take days', () => {
    const totalMs = Array.from({ length: 100 }, (_, i) => pinLockoutMs(i + 1)).reduce((a, b) => a + b, 0);
    expect(totalMs).toBeGreaterThan(3 * 24 * 60 * 60_000);
  });
});

describe('pinLockoutMessage', () => {
  const now = 1_000_000;

  it('counts down in seconds under a minute', () => {
    expect(pinLockoutMessage(now + 30_000, now)).toBe(
      'Liian monta väärää yritystä. Yritä uudelleen 30 sekunnin kuluttua.'
    );
  });

  it('rounds a partial second up, never showing 0 while still locked', () => {
    expect(pinLockoutMessage(now + 200, now)).toBe(
      'Liian monta väärää yritystä. Yritä uudelleen 1 sekunnin kuluttua.'
    );
  });

  it('switches to minutes from a minute up', () => {
    expect(pinLockoutMessage(now + 5 * 60_000, now)).toBe(
      'Liian monta väärää yritystä. Yritä uudelleen 5 minuutin kuluttua.'
    );
  });
});

describe('describeWeakPin', () => {
  it.each(['0000', '1111', '999999', '1234', '123456', '4321', '987654', '0123'])(
    'rejects an easily guessed PIN: %s',
    (pin) => {
      expect(describeWeakPin(pin)).toBe('PIN-koodi on liian helppo arvata - vältä toistuvia ja peräkkäisiä numeroita.');
    }
  );

  it.each(['2580', '1357', '804291', '1123'])('accepts %s', (pin) => {
    expect(describeWeakPin(pin)).toBeNull();
  });
});
