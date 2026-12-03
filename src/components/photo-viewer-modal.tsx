import { Image } from 'expo-image';
import { Modal, Pressable, StyleSheet } from 'react-native';

export type PhotoViewerModalProps = {
  // Visible whenever this is non-null; shows that photo.
  uri: string | null;
  onClose: () => void;
};

// A full-screen photo viewer on a dark backdrop, tap-anywhere-to-close.
export function PhotoViewerModal({ uri, onClose }: PhotoViewerModalProps) {
  return (
    <Modal visible={uri !== null} animationType="fade" transparent onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sulje"
        style={styles.backdrop}
        onPress={onClose}>
        {uri && <Image source={{ uri }} style={styles.image} contentFit="contain" />}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '90%',
  },
});
