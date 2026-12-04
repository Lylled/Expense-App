import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

/** Reads a usePersistedChoice setting directly - for code that needs the
 * stored value at a specific moment and can't risk the hook's default
 * standing in for it because the stored one hasn't loaded yet. */
export async function readPersistedChoice<T extends string>(
  storageKey: string,
  validValues: readonly T[],
  defaultValue: T
): Promise<T> {
  try {
    const stored = await AsyncStorage.getItem(storageKey);
    return stored && (validValues as readonly string[]).includes(stored) ? (stored as T) : defaultValue;
  } catch {
    return defaultValue;
  }
}

/** A string-valued setting persisted in AsyncStorage, keyed by `storageKey`,
 * falling back to `defaultValue` until the stored value loads (or if it was
 * never set, or no longer matches `validValues`). The third element says
 * whether that load has finished - for a caller that must not act on the
 * default in the meantime. */
export function usePersistedChoice<T extends string>(
  storageKey: string,
  validValues: readonly T[],
  defaultValue: T
): [T, (next: T) => void, boolean] {
  const [value, setValue] = useState<T>(defaultValue);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    readPersistedChoice(storageKey, validValues, defaultValue).then((stored) => {
      setValue(stored);
      setIsLoaded(true);
    });
    // Every call site passes a module-level constant array for validValues,
    // so this is safe to depend on without re-running on every render.
  }, [storageKey, validValues, defaultValue]);

  function update(next: T) {
    setValue(next);
    AsyncStorage.setItem(storageKey, next).catch(() => {});
  }

  return [value, update, isLoaded];
}
