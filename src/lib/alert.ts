import { Alert, type AlertButton } from 'react-native';

export type { AlertButton };

// Thin wrapper so call sites can import one thing regardless of platform -
// see alert.web.ts, which RN's own Alert.alert can't be a drop-in
// replacement for (it's a no-op on web).
export function alert(title: string, message?: string, buttons?: AlertButton[]): void {
  Alert.alert(title, message, buttons);
}
