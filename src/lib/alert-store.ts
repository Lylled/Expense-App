import { useEffect, useState } from 'react';

// Plain shared module (not a .ts/.web.ts split pair) so alert.web.ts and
// alert-host.web.tsx - both web-only themselves - can share this state via
// one unambiguous import; it's never reached from a native bundle since
// nothing native-side imports either of those two files.

export type AlertButtonStyle = 'default' | 'cancel' | 'destructive';

export type AlertButton = {
  text: string;
  onPress?: () => void;
  style?: AlertButtonStyle;
};

export type AlertState = { title: string; message?: string; buttons: AlertButton[] };

let currentAlert: AlertState | null = null;
let listeners: ((state: AlertState | null) => void)[] = [];

export function showAlert(state: AlertState): void {
  currentAlert = state;
  for (const listener of listeners) listener(state);
}

export function dismissAlert(): void {
  currentAlert = null;
  for (const listener of listeners) listener(null);
}

export function useAlertState(): AlertState | null {
  const [state, setLocalState] = useState<AlertState | null>(currentAlert);

  useEffect(() => {
    listeners.push(setLocalState);
    return () => {
      listeners = listeners.filter((listener) => listener !== setLocalState);
    };
  }, []);

  return state;
}
