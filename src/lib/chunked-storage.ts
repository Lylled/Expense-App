// A key-value store wrapper that splits long values across several keys.
// expo-secure-store (Android Keystore / iOS Keychain) warns that values over
// 2048 bytes may not be stored reliably, and a Supabase session - access
// token, refresh token and user object, more with Google sign-in's
// metadata - can exceed that. Pure (the underlying store is injected) so it
// can be unit-tested; supabase-storage.ts wires it to SecureStore.

export type KeyValueStore = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

// Characters, not bytes: a session is JSON of ASCII tokens and ids, so 1800
// leaves room under 2048 bytes even with some multi-byte characters in a
// display name.
export const CHUNK_SIZE = 1800;

// Stored under the key itself when the value is split: "<marker><count>".
const CHUNKED_MARKER = '__chunked__:';

function chunkKey(key: string, index: number): string {
  return `${key}.${index}`;
}

function chunkCount(marker: string | null): number {
  if (!marker?.startsWith(CHUNKED_MARKER)) return 0;
  const count = Number(marker.slice(CHUNKED_MARKER.length));
  return Number.isInteger(count) && count > 0 ? count : 0;
}

export function createChunkedStorage(store: KeyValueStore): KeyValueStore {
  async function removeChunks(key: string, from: number, to: number) {
    for (let index = from; index < to; index += 1) await store.removeItem(chunkKey(key, index));
  }

  return {
    async getItem(key) {
      const head = await store.getItem(key);
      const count = chunkCount(head);
      if (count === 0) return head;

      const chunks: string[] = [];
      for (let index = 0; index < count; index += 1) {
        const chunk = await store.getItem(chunkKey(key, index));
        // A half-written value is worse than none: the caller (Supabase
        // Auth) then just asks the user to sign in again.
        if (chunk === null) return null;
        chunks.push(chunk);
      }
      return chunks.join('');
    },

    async setItem(key, value) {
      const previousCount = chunkCount(await store.getItem(key));

      if (value.length <= CHUNK_SIZE) {
        await store.setItem(key, value);
        await removeChunks(key, 0, previousCount);
        return;
      }

      const count = Math.ceil(value.length / CHUNK_SIZE);
      for (let index = 0; index < count; index += 1) {
        await store.setItem(chunkKey(key, index), value.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE));
      }
      await store.setItem(key, `${CHUNKED_MARKER}${count}`);
      await removeChunks(key, count, previousCount);
    },

    async removeItem(key) {
      const count = chunkCount(await store.getItem(key));
      await store.removeItem(key);
      await removeChunks(key, 0, count);
    },
  };
}
