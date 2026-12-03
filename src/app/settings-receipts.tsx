import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChipSelect } from '@/components/chip-select';
import { PhotoViewerModal } from '@/components/photo-viewer-modal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon } from '@/components/icon';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { usePersistedChoice } from '@/hooks/use-persisted-choice';
import { alert } from '@/lib/alert';
import {
  RECEIPT_RETENTION_LABELS,
  RECEIPT_RETENTION_MODES,
  RECEIPT_RETENTION_STORAGE_KEY,
  RECEIPT_STORAGE_LABELS,
  RECEIPT_STORAGE_MODES,
  RECEIPT_STORAGE_STORAGE_KEY,
  deleteReceiptPhoto,
  expiredReceiptPhotos,
  listReceiptPhotos,
  type ReceiptRetention,
  type ReceiptStorageMode,
  type SavedReceiptPhoto,
} from '@/lib/receipt-storage';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/hooks/use-theme';

export default function SettingsReceiptsScreen() {
  const theme = useTheme();
  const [receiptStorageMode, setReceiptStorageMode] = usePersistedChoice(
    RECEIPT_STORAGE_STORAGE_KEY,
    RECEIPT_STORAGE_MODES,
    'none'
  );
  const [receiptRetention, setReceiptRetention] = usePersistedChoice<ReceiptRetention>(
    RECEIPT_RETENTION_STORAGE_KEY,
    RECEIPT_RETENTION_MODES,
    '24months'
  );
  const [photos, setPhotos] = useState<SavedReceiptPhoto[]>([]);
  const [viewingUri, setViewingUri] = useState<string | null>(null);

  // Independent of the current storage mode selection - photos saved while
  // "Sovelluksen muisti" was active stay listed here even after switching
  // away from it. Expired ones (per the retention setting, also independent
  // of the current mode) are purged on every visit rather than needing a
  // background task: the retention setting is only changed from this same
  // screen, so this is the one place guaranteed to run again afterwards.
  useFocusEffect(
    useCallback(() => {
      const current = listReceiptPhotos();
      const expired = expiredReceiptPhotos(current, receiptRetention);

      if (expired.length > 0) {
        for (const photo of expired) deleteReceiptPhoto(photo.uri);
        const expiredUris = new Set(expired.map((photo) => photo.uri));
        supabase
          .from('expenses')
          .update({ receipt_photo_uri: null })
          .in('receipt_photo_uri', [...expiredUris])
          .then(() => {}, () => {});
        setPhotos(current.filter((photo) => !expiredUris.has(photo.uri)));
      } else {
        setPhotos(current);
      }
    }, [receiptRetention])
  );

  async function handleDeletePhoto(uri: string) {
    deleteReceiptPhoto(uri);
    setPhotos((current) => current.filter((photo) => photo.uri !== uri));

    // Any expense that pointed to this photo would otherwise show a 📷
    // button for an image that no longer exists.
    await supabase.from('expenses').update({ receipt_photo_uri: null }).eq('receipt_photo_uri', uri);
  }

  function confirmDeletePhoto(uri: string) {
    alert('Poista kuittikuva', 'Tätä ei voi perua.', [
      { text: 'Peruuta', style: 'cancel' },
      { text: 'Poista', style: 'destructive', onPress: () => handleDeletePhoto(uri) },
    ]);
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={styles.closeButton}
          hitSlop={Spacing.two}>
          <ThemedText type="link">Sulje</ThemedText>
        </Pressable>

        <ThemedText type="title">Kuittikuvat</ThemedText>

        <ThemedView type="surface" style={styles.section}>
          <ThemedText type="small" themeColor="textSecondary">
            Minne kuitista otettu kuva tallennetaan kuvauksen jälkeen.
          </ThemedText>
          <ChipSelect
            options={(Object.keys(RECEIPT_STORAGE_LABELS) as ReceiptStorageMode[]).map((mode) => ({
              value: mode,
              label: RECEIPT_STORAGE_LABELS[mode],
            }))}
            selectedValue={receiptStorageMode}
            onSelect={setReceiptStorageMode}
          />
        </ThemedView>

        <ThemedView type="surface" style={styles.section}>
          <ThemedText type="small" themeColor="textSecondary">
            Kuinka kauan sovelluksen muistiin tallennetut kuittikuvat säilytetään. Ei koske
            laitteen muistiin tallennettuja kuvia.
          </ThemedText>
          <ChipSelect
            options={(Object.keys(RECEIPT_RETENTION_LABELS) as ReceiptRetention[]).map(
              (retention) => ({ value: retention, label: RECEIPT_RETENTION_LABELS[retention] })
            )}
            selectedValue={receiptRetention}
            onSelect={setReceiptRetention}
          />
        </ThemedView>

        <ThemedText type="small" themeColor="textSecondary" style={styles.disclaimer}>
          Sovellus ei ole kirjanpidollinen kuittiarkisto eikä vastaa kuittien lakisääteisestä
          säilyttämisestä - tarkista oman kirjanpitosi tai verottajan vaatimukset erikseen.
        </ThemedText>

        <ThemedView type="surface" style={styles.section}>
          <ThemedText type="smallBold">Tallennetut kuittikuvat ({photos.length})</ThemedText>
          {photos.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              Ei tallennettuja kuittikuvia.
            </ThemedText>
          ) : (
            <View style={styles.photoGrid}>
              {photos.map((photo) => (
                <View key={photo.uri} style={styles.photoTile}>
                  <Pressable accessibilityRole="button" onPress={() => setViewingUri(photo.uri)}>
                    <Image source={{ uri: photo.uri }} style={styles.photoThumbnail} contentFit="cover" />
                  </Pressable>
                  <Pressable
                    onPress={() => confirmDeletePhoto(photo.uri)}
                    style={[styles.photoDeleteButton, { backgroundColor: theme.danger }]}
                    hitSlop={Spacing.three}
                    accessibilityRole="button"
                    accessibilityLabel="Poista kuitin kuva">
                    <Icon name="close" size={16} color="onDanger" />
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </ThemedView>
      </SafeAreaView>

      <PhotoViewerModal uri={viewingUri} onClose={() => setViewingUri(null)} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    gap: Spacing.three,
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
  },
  closeButton: {
    alignSelf: 'flex-start',
  },
  disclaimer: {
    textAlign: 'center',
  },
  section: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  photoTile: {
    width: 90,
    height: 90,
  },
  photoThumbnail: {
    width: 90,
    height: 90,
    borderRadius: Spacing.two,
  },
  photoDeleteButton: {
    position: 'absolute',
    top: -Spacing.one,
    right: -Spacing.one,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
