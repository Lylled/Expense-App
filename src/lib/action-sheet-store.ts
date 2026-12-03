import { useEffect, useState } from 'react';

// State for the app's one action sheet (ActionSheetHost, mounted once in the
// root layout). One shared sheet rather than a menu component per list row:
// a list of 50 expenses then has 50 plain icon buttons, not 50 native menus,
// and there's no platform limit on how many choices it can offer (Android's
// native Alert silently keeps only the first three buttons).

export type ActionSheetAction = {
  label: string;
  onPress: () => void;
  destructive?: boolean;
};

export type ActionSheetState = {
  title: string;
  message?: string;
  actions: ActionSheetAction[];
};

let current: ActionSheetState | null = null;
let listeners: ((state: ActionSheetState | null) => void)[] = [];

function emit(state: ActionSheetState | null) {
  current = state;
  for (const listener of listeners) listener(state);
}

/** Opens the action sheet. A "Peruuta" row is always added by the host. */
export function showActionSheet(state: ActionSheetState): void {
  emit(state);
}

export function dismissActionSheet(): void {
  emit(null);
}

/** Closes the sheet first, then runs the chosen action - so an action that
 * opens another sheet or dialog isn't immediately closed again. */
export function chooseAction(action: ActionSheetAction): void {
  emit(null);
  action.onPress();
}

export function getActionSheetState(): ActionSheetState | null {
  return current;
}

export function useActionSheetState(): ActionSheetState | null {
  const [state, setState] = useState<ActionSheetState | null>(current);
  useEffect(() => {
    listeners.push(setState);
    return () => {
      listeners = listeners.filter((listener) => listener !== setState);
    };
  }, []);
  return state;
}
