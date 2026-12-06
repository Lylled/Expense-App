import { useEffect } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, type StyleProp, type TextStyle } from 'react-native';

import { ThemedText, type ThemedTextProps } from '@/components/themed-text';

type StatusMessageProps = {
  message: string;
  type?: ThemedTextProps['type'];
  style?: StyleProp<TextStyle>;
};

// An error or status line that appears after the user did something (saved,
// signed in, sent). Screen readers announce it when it changes: Android and
// web through the live region, iOS (which has no live regions) through an
// explicit announcement. The live region stays mounted while empty, since
// TalkBack and web screen readers only announce a change inside a region that
// already exists - not one that appears together with its text.
export function StatusMessage({ message, type = 'small', style }: StatusMessageProps) {
  useEffect(() => {
    if (Platform.OS === 'ios' && message !== '') {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, [message]);

  return (
    <ThemedText
      type={type}
      style={message === '' ? styles.empty : style}
      accessibilityLiveRegion="polite"
      aria-live="polite">
      {message}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  // Out of the layout (an absolute child takes no flex gap) while empty.
  empty: {
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    opacity: 0,
  },
});
