import { RefreshControl, type RefreshControlProps } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/** Pull-to-refresh in the theme's colors. Pass it as a list's or
 * ScrollView's `refreshControl`; the props come from usePullToRefresh. */
export function ThemedRefreshControl(props: RefreshControlProps) {
  const theme = useTheme();
  return (
    <RefreshControl
      tintColor={theme.textSecondary}
      colors={[theme.primary]}
      progressBackgroundColor={theme.surface}
      {...props}
    />
  );
}
