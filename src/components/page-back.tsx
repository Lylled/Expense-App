import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

export type PageBackProps = {
  // The page's own title - shown in the web breadcrumb (page-back.web.tsx).
  title: string;
};

// On a phone, pages opened on top of the tabs are modal sheets: "Sulje"
// dismisses them. The web build shows a breadcrumb instead.
export function PageBack(_props: PageBackProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.back()}
      style={styles.close}
      hitSlop={Spacing.two}>
      <ThemedText type="link">Sulje</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  close: {
    alignSelf: 'flex-start',
  },
});
