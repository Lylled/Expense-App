import { Platform, useWindowDimensions } from 'react-native';

// Wide enough for website-style layouts (tables, two columns) - only ever on
// the web build; the native app keeps its phone layout at any size.
const WIDE_BREAKPOINT = 900;

export function useWideLayout(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= WIDE_BREAKPOINT;
}
