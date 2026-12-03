import { StyleSheet, View } from 'react-native';

import { type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ProgressBarProps = {
  // 0-100; anything above 100 draws a full bar.
  percentage: number;
  color?: ThemeColor;
};

/** A thin horizontal bar on a backgroundElement track - Koosteet's category
 * shares and budget progress. Decorative: the figures it shows are always
 * also written out next to it. */
export function ProgressBar({ percentage, color = 'primary' }: ProgressBarProps) {
  const theme = useTheme();
  return (
    <View style={[styles.track, { backgroundColor: theme.backgroundElement }]} accessible={false}>
      <View
        style={[
          styles.fill,
          { backgroundColor: theme[color], width: `${Math.max(0, Math.min(percentage, 100))}%` },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
});
