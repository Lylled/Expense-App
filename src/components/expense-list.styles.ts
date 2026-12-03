import { StyleSheet } from 'react-native';

import { BottomTabInset, PageGutter, PageMaxWidth, Spacing } from '@/constants/theme';

// Shared between the Menot tab and the category-expenses screen.
export const expenseListStyles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
  // The part of the screen above the scrolling list (title, form, etc.) -
  // centered separately from listContent below, since the FlatList itself
  // must stay full width: that's what it measures its web scrollbar
  // against, and a centered FlatList would strand that scrollbar in the
  // middle of the page instead of the browser window's edge.
  header: {
    gap: Spacing.three,
    alignSelf: 'center',
    maxWidth: PageMaxWidth + 2 * PageGutter,
    width: '100%',
    paddingHorizontal: PageGutter,
  },
  centerText: {
    textAlign: 'center',
  },
  listContent: {
    paddingBottom: BottomTabInset + Spacing.three,
    alignSelf: 'center',
    maxWidth: PageMaxWidth + 2 * PageGutter,
    width: '100%',
    paddingHorizontal: PageGutter,
  },
});
