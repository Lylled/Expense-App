import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

// The bottom sheets Luokat opens (sharing, archiving): a dimmed backdrop that
// closes on tap, and a rounded surface sheet under it.
export const sheetStyles = StyleSheet.create({
  keyboardAvoiding: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  sheet: {
    maxHeight: '80%',
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  closeButton: {
    alignItems: 'center',
    paddingVertical: Spacing.two,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  input: {
    flex: 1,
  },
});
