import { showAlert, type AlertButton } from '@/lib/alert-store';

export type { AlertButton };

// react-native-web's Alert.alert is a no-op (RN core itself ships no web
// implementation), so every call site that shows a confirmation or a choice
// of buttons would otherwise silently do nothing on web. This re-implements
// just enough of the same imperative API (title/message/buttons) via a
// shared store (alert-store.ts) an AlertHost (mounted once, in
// _layout.tsx) renders as an actual modal - see alert-host.web.tsx.
export function alert(title: string, message?: string, buttons?: AlertButton[]): void {
  showAlert({ title, message, buttons: buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }] });
}
