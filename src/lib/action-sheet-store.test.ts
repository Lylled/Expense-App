import {
  chooseAction,
  dismissActionSheet,
  getActionSheetState,
  showActionSheet,
} from '@/lib/action-sheet-store';

describe('action sheet store', () => {
  afterEach(() => dismissActionSheet());

  it('keeps every action, however many - no three-button limit', () => {
    const actions = ['Vain tämä', 'Tämä ja tulevat', 'Kaikki esiintymät', 'Neljäs'].map((label) => ({
      label,
      onPress: jest.fn(),
    }));
    showActionSheet({ title: 'Poista toistuva meno', actions });
    expect(getActionSheetState()?.actions.map((action) => action.label)).toEqual([
      'Vain tämä',
      'Tämä ja tulevat',
      'Kaikki esiintymät',
      'Neljäs',
    ]);
  });

  it('closes the sheet before running the chosen action', () => {
    const seenWhileRunning: unknown[] = [];
    const action = { label: 'Poista', onPress: () => seenWhileRunning.push(getActionSheetState()) };
    showActionSheet({ title: 'Meno', actions: [action] });
    chooseAction(action);
    expect(seenWhileRunning).toEqual([null]);
  });

  it('lets an action open a follow-up sheet that stays open', () => {
    const followUp = { title: 'Oletko varma?', actions: [{ label: 'Kyllä', onPress: jest.fn() }] };
    const action = { label: 'Poista', onPress: () => showActionSheet(followUp) };
    showActionSheet({ title: 'Meno', actions: [action] });
    chooseAction(action);
    expect(getActionSheetState()).toBe(followUp);
  });

  it('dismisses without running anything', () => {
    const onPress = jest.fn();
    showActionSheet({ title: 'Meno', actions: [{ label: 'Poista', onPress }] });
    dismissActionSheet();
    expect(getActionSheetState()).toBeNull();
    expect(onPress).not.toHaveBeenCalled();
  });
});
