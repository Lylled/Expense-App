import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

// Shared between category-dropdown.tsx and category-dropdown.android.tsx.
export const categoryDropdownStyles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  chevron: {
    color: '#8A8A8E',
  },
});
