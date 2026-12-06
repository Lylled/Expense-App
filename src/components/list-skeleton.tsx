import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// Varied widths so the placeholder reads as a list of different entries.
const TITLE_WIDTHS: DimensionValue[] = ['62%', '48%', '70%', '55%', '40%', '66%'];

type ListSkeletonProps = {
  /** How many placeholder rows. */
  rows?: number;
};

/** Placeholder rows shaped like the list that's loading, shown on the
 * first load instead of a lone spinner, so the page doesn't jump when the
 * content arrives. Pulses gently unless the user has reduced motion on. */
export function ListSkeleton({ rows = 6 }: ListSkeletonProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withRepeat(withTiming(0.5, { duration: 800 }), -1, true);
  }, [reduceMotion, opacity]);

  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const bar = { backgroundColor: theme.backgroundElement };

  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Ladataan…" accessible>
      <Animated.View style={pulse}>
        <ThemedView type="surface" style={styles.card}>
          {Array.from({ length: rows }, (_, index) => (
            <View
              key={index}
              style={[
                styles.row,
                index > 0 && { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth },
              ]}>
              <View style={styles.text}>
                <View style={[styles.bar, bar, { width: TITLE_WIDTHS[index % TITLE_WIDTHS.length] }]} />
                <View style={[styles.bar, styles.subBar, bar]} />
              </View>
              <View style={[styles.bar, styles.amountBar, bar]} />
            </View>
          ))}
        </ThemedView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  text: {
    flex: 1,
    gap: Spacing.two,
  },
  bar: {
    height: 12,
    borderRadius: Spacing.one,
  },
  subBar: {
    width: '30%',
    height: 10,
  },
  amountBar: {
    width: 64,
  },
});
