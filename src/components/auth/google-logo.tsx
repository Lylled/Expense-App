import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

// A bundled image (not react-native-svg, which needs a native rebuild to
// take effect) reproducing Google's official "G" mark per
// developers.google.com/identity/branding-guidelines - colors and shape
// aren't ours to alter.
export function GoogleLogo({ size = 18 }: { size?: number }) {
  return (
    <Image
      source={require('@/assets/images/google-logo.png')}
      style={[styles.image, { width: size, height: size }]}
    />
  );
}

const styles = StyleSheet.create({
  image: {
    aspectRatio: 1,
  },
});
