import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import type { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type SFSymbol = Exclude<SymbolViewProps['name'], object>;
type MaterialSymbol = NonNullable<Extract<SymbolViewProps['name'], object>['android']>;

// The app's one icon set: Material Symbols on Android and web, the matching
// SF Symbol on iOS. Add a name here rather than reaching for a text glyph or
// an emoji, which render differently on every platform and font.
const ICONS = {
  add: { ios: 'plus', material: 'add' },
  arrowBack: { ios: 'arrow.left', material: 'arrow_back' },
  check: { ios: 'checkmark', material: 'check' },
  checkCircle: { ios: 'checkmark.circle', material: 'check_circle' },
  chevronDown: { ios: 'chevron.down', material: 'expand_more' },
  chevronLeft: { ios: 'chevron.left', material: 'chevron_left' },
  chevronRight: { ios: 'chevron.right', material: 'chevron_right' },
  close: { ios: 'xmark', material: 'close' },
  delete: { ios: 'trash', material: 'delete' },
  download: { ios: 'square.and.arrow.down', material: 'download' },
  edit: { ios: 'pencil', material: 'edit' },
  group: { ios: 'person.2', material: 'group' },
  more: { ios: 'ellipsis', material: 'more_horiz' },
  personAdd: { ios: 'person.badge.plus', material: 'person_add' },
  receipt: { ios: 'doc.text', material: 'receipt_long' },
  repeat: { ios: 'repeat', material: 'repeat' },
  settings: { ios: 'gearshape', material: 'settings' },
} as const satisfies Record<string, { ios: SFSymbol; material: MaterialSymbol }>;

export type IconName = keyof typeof ICONS;

export type IconProps = {
  name: IconName;
  size?: number;
  color?: ThemeColor;
};

export function Icon({ name, size = 20, color = 'text' }: IconProps) {
  const theme = useTheme();
  const { ios, material } = ICONS[name];

  return (
    <SymbolView
      name={{ ios, android: material, web: material }}
      size={size}
      tintColor={theme[color]}
      // Decorative by default: the control around it carries the label.
      accessible={false}
    />
  );
}
