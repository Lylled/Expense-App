import { useWindowDimensions, type ViewStyle } from 'react-native';

import { FormMaxWidth, PageGutter, PageMaxWidth } from '@/constants/theme';
import { useWideLayout } from '@/hooks/use-wide-layout';

// Wide web layout for a form or settings page: the page column shares the
// site header's measure, so the page title lines up with the logo, while
// the content itself stays at a readable FormMaxWidth, left-aligned. Spread
// onto the element that already centers the page (its own style keeps the
// phone layout).
//
// `includesGutter`: the element also carries the page's side padding
// (PageGutter), rather than sitting inside a parent that does.
export function usePageColumn({ includesGutter = false } = {}): ViewStyle {
  const wide = useWideLayout();
  const { width } = useWindowDimensions();
  if (!wide) return {};

  const contentWidth = Math.min(width - 2 * PageGutter, PageMaxWidth);
  const gutter = includesGutter ? PageGutter : 0;
  return {
    maxWidth: PageMaxWidth + 2 * gutter,
    paddingRight: gutter + Math.max(0, contentWidth - FormMaxWidth),
  };
}
