import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

// Shared between category-dropdown.tsx and category-dropdown.android.tsx.
export const categoryDropdownStyles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Spacing.two,
    // Same outline as a text input (TextFieldStyle), so a dropdown on a card
    // reads as a field.
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
