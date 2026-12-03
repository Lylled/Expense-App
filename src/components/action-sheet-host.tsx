import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BackdropStyle, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { chooseAction, dismissActionSheet, useActionSheetState } from '@/lib/action-sheet-store';

/** Renders the sheet opened with showActionSheet (action-sheet-store.ts).
 * Mounted once, in the root layout, on every platform. */
export function ActionSheetHost() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const state = useActionSheetState();

  return (
    <Modal visible={state !== null} transparent animationType="slide" onRequestClose={dismissActionSheet}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sulje"
        style={styles.backdrop}
        onPress={dismissActionSheet}
      />
      <View style={styles.bottom} pointerEvents="box-none">
        <ThemedView
          type="surface"
          style={[styles.sheet, { paddingBottom: Spacing.three + insets.bottom }]}
          accessibilityViewIsModal>
          {state && (
            <>
              <View style={styles.header}>
                <ThemedText type="smallBold" style={styles.centerText} numberOfLines={2}>
                  {state.title}
                </ThemedText>
                {!!state.message && (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                    {state.message}
                  </ThemedText>
                )}
              </View>
              {state.actions.map((action) => (
                <Pressable
                  key={action.label}
                  accessibilityRole="button"
                  onPress={() => chooseAction(action)}
                  style={({ pressed }) => [
                    styles.row,
                    { borderTopColor: theme.border },
                    pressed && { backgroundColor: theme.backgroundSelected },
                  ]}>
                  <ThemedText
                    type="smallBold"
                    themeColor={action.destructive ? 'danger' : 'text'}
                    style={styles.centerText}>
                    {action.label}
                  </ThemedText>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                onPress={dismissActionSheet}
                style={({ pressed }) => [
                  styles.row,
                  { borderTopColor: theme.border },
                  pressed && { backgroundColor: theme.backgroundSelected },
                ]}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                  Peruuta
                </ThemedText>
              </Pressable>
            </>
          )}
        </ThemedView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: BackdropStyle,
  bottom: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    paddingTop: Spacing.three,
  },
  header: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
    gap: Spacing.one,
  },
  centerText: {
    textAlign: 'center',
  },
  row: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
