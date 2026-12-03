import { CHUNK_SIZE, createChunkedStorage, type KeyValueStore } from '@/lib/chunked-storage';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
}

describe('createChunkedStorage', () => {
  it('stores a small value as-is under its own key', async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store);
    await storage.setItem('session', 'pieni');
    expect([...store.data.entries()]).toEqual([['session', 'pieni']]);
    expect(await storage.getItem('session')).toBe('pieni');
  });

  it('splits a large value so no stored piece exceeds the chunk size, and reassembles it', async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store);
    const value = 'x'.repeat(CHUNK_SIZE * 2 + 17);
    await storage.setItem('session', value);
    for (const stored of store.data.values()) expect(stored.length).toBeLessThanOrEqual(CHUNK_SIZE);
    expect(await storage.getItem('session')).toBe(value);
  });

  it('removes leftover chunks when a value shrinks', async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store);
    await storage.setItem('session', 'x'.repeat(CHUNK_SIZE * 3));
    await storage.setItem('session', 'y'.repeat(CHUNK_SIZE + 1));
    expect(store.data.size).toBe(3); // marker + 2 chunks
    await storage.setItem('session', 'pieni');
    expect([...store.data.keys()]).toEqual(['session']);
  });

  it('removes every chunk', async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store);
    await storage.setItem('session', 'x'.repeat(CHUNK_SIZE * 2));
    await storage.removeItem('session');
    expect(store.data.size).toBe(0);
    expect(await storage.getItem('session')).toBeNull();
  });

  it('reads a large value saved whole before chunking existed', async () => {
    const store = memoryStore();
    const legacy = 'z'.repeat(CHUNK_SIZE * 2);
    store.data.set('session', legacy);
    expect(await createChunkedStorage(store).getItem('session')).toBe(legacy);
  });

  it('treats a value with a missing chunk as no value rather than a corrupt one', async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store);
    await storage.setItem('session', 'x'.repeat(CHUNK_SIZE * 2));
    store.data.delete('session.1');
    expect(await storage.getItem('session')).toBeNull();
  });
});
