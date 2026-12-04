import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

type PendingInviteBannerProps = {
  inviterName: string | undefined;
  // undefined until the category's row has loaded.
  categoryName: string | undefined;
  onRespond: (accept: boolean) => void;
};

/** "X kutsui sinut jakamaan luokan Y" with accept/decline, at the top of
 * Luokat for each invite still waiting for the caller's answer. */
export function PendingInviteBanner({ inviterName, categoryName, onRespond }: PendingInviteBannerProps) {
  return (
    <ThemedView type="backgroundSelected" style={styles.banner}>
      <ThemedText type="small">
        {inviterName || 'Joku'} kutsui sinut jakamaan luokan &quot;{categoryName ?? '…'}&quot;.
      </ThemedText>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => onRespond(true)}>
          <ThemedText type="linkPrimary">Hyväksy</ThemedText>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onRespond(false)}>
          <ThemedText type="small">Hylkää</ThemedText>
        </Pressable>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.four,
  },
});
