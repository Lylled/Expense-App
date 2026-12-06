import { useEffect } from 'react';
import { AccessibilityInfo, Platform, type StyleProp, type TextStyle } from 'react-native';

import { ThemedText, type ThemedTextProps } from '@/components/themed-text';

type StatusMessageProps = {
  message: string;
  type?: ThemedTextProps['type'];
  style?: StyleProp<TextStyle>;
};

// An error or status line that appears after the user did something (saved,
// signed in, sent). Screen readers announce it when it changes: Android and
// web through the live region, iOS (which has no live regions) through an
// explicit announcement.
export function StatusMessage({ message, type = 'small', style }: StatusMessageProps) {
  useEffect(() => {
    if (Platform.OS === 'ios' && message !== '') {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, [message]);

  if (message === '') return null;
  return (
    <ThemedText type={type} style={style} accessibilityLiveRegion="polite">
      {message}
    </ThemedText>
  );
}
