import AsyncStorage from '@react-native-async-storage/async-storage';

// Web: expo-secure-store has no web implementation, so this keeps the
// previous (unencrypted) behavior - no regression, since there's no
// browser-equivalent of Keystore/Keychain to move it to.
export const supabaseAuthStorage = AsyncStorage;
