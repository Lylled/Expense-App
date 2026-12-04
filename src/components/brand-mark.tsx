import Svg, { Circle, Path } from 'react-native-svg';

import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// The Menoluotsi mark ("Ruori ja euro"): a ship's wheel with handles outside
// the rim and a euro filling the inside, all in one colour. Same geometry as
// assets/brand/menoluotsi-mark.svg, drawn in the current theme's colors so
// it works on light and dark surfaces.
export type BrandMarkProps = {
  size?: number;
  // 'onBrand' draws the light version used on a spruce-green background.
  tone?: 'theme' | 'onBrand';
};

export function BrandMark({ size = 28, tone = 'theme' }: BrandMarkProps) {
  const theme = useTheme();
  // A two-colour logo: the whole mark in one colour on its background.
  const color = tone === 'onBrand' ? Brand.markLight : theme.primary;

  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path
        d="M53.5 32H60.5M47.2 47.2L52.2 52.2M32 53.5V60.5M16.8 47.2L11.8 52.2M10.5 32H3.5M16.8 16.8L11.8 11.8M32 10.5V3.5M47.2 16.8L52.2 11.8"
        stroke={color}
        strokeWidth={4.5}
        strokeLinecap="round"
      />
      <Circle cx={32} cy={32} r={19} stroke={color} strokeWidth={5} fill="none" />
      <Path
        d="M40.57 23.57A11 11 0 1 0 40.57 40.43"
        stroke={color}
        strokeWidth={4.5}
        strokeLinecap="round"
        fill="none"
      />
      <Path d="M19 29H33M19 35H33" stroke={color} strokeWidth={3.5} strokeLinecap="round" />
    </Svg>
  );
}
