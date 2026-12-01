import * as SecureStore from 'expo-secure-store';

// Native: Supabase's session (access/refresh tokens) is encrypted at rest via
// Android Keystore/iOS Keychain instead of sitting in plaintext AsyncStorage.
// Note: some older iOS releases have refused SecureStore values over ~2KB -
// a Supabase session (which embeds the full user object) could exceed that
// on iOS, though this hasn't been an issue on Android.
export const supabaseAuthStorage = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};
