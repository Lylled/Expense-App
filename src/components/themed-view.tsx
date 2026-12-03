import { StyleSheet, View, type ViewProps } from 'react-native';

import { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedViewProps = ViewProps & {
  type?: ThemeColor;
};

export function ThemedView({ style, type = 'background', ...otherProps }: ThemedViewProps) {
  const theme = useTheme();

  return (
    <View
      style={[
        { backgroundColor: theme[type] },
        // Cards sit on a near-white background; a hairline keeps their edge
        // visible (especially in light mode) without a shadow.
        type === 'surface' && { borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
        style,
      ]}
      {...otherProps}
    />
  );
}
