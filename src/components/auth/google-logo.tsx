import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

// A bundled image (not react-native-svg, which needs a native rebuild to
// take effect) reproducing Google's official "G" mark per
// developers.google.com/identity/branding-guidelines - colors and shape
// aren't ours to alter.
//
// Decorative: the button next to it already says "Google", so the whole
// image is hidden from screen readers (aria-hidden on web).
export function GoogleLogo({ size = 18 }: { size?: number }) {
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants">
      <Image
        source={require('@/assets/images/google-logo.png')}
        style={[styles.image, { width: size, height: size }]}
        accessible={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  image: {
    aspectRatio: 1,
  },
});
