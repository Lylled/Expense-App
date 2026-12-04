import * as SecureStore from 'expo-secure-store';

import { createChunkedStorage } from '@/lib/chunked-storage';

// Native: Supabase's session (access/refresh tokens) is encrypted at rest via
// Android Keystore/iOS Keychain instead of sitting in plaintext AsyncStorage.
// SecureStore warns that values over 2048 bytes may not be stored reliably,
// and a session (which embeds the full user object) can exceed that, so long
// values are split across several keys (chunked-storage.ts). A session saved
// whole before that still reads back as-is.
export const supabaseAuthStorage = createChunkedStorage({
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  removeItem: (key) => SecureStore.deleteItemAsync(key),
});
