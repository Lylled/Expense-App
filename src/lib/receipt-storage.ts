import { Directory, File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';

export type ReceiptStorageMode = 'none' | 'app' | 'device';

export const RECEIPT_STORAGE_MODES: readonly ReceiptStorageMode[] = ['none', 'app', 'device'];
export const RECEIPT_STORAGE_STORAGE_KEY = 'receipt-storage-mode';

export const RECEIPT_STORAGE_LABELS: Record<ReceiptStorageMode, string> = {
  none: 'Ei tallenneta',
  app: 'Sovelluksen muisti',
  device: 'Laitteen muisti',
};

// How long a photo kept in the app's own storage survives before it's
// cleaned up automatically - doesn't apply to "Laitteen muisti" (the phone's
// gallery), which the app has no control over once saved there.
export type ReceiptRetention = '24months' | 'forever';

export const RECEIPT_RETENTION_MODES: readonly ReceiptRetention[] = ['24months', 'forever'];
export const RECEIPT_RETENTION_STORAGE_KEY = 'receipt-retention-mode';

export const RECEIPT_RETENTION_LABELS: Record<ReceiptRetention, string> = {
  '24months': '24 kuukautta',
  forever: 'Ikuisesti',
};

const RETENTION_MONTHS = 24;

function receiptsDirectory(): Directory {
  return new Directory(Paths.document, 'kuitit');
}

// Where a scanned receipt's photo ends up, per the user's Asetukset choice.
// Returns the photo's own URI when it can be read back later (app storage,
// to link onto the resulting expense rows), or null when there's nothing to
// link to: either nothing was saved, or it went to the phone's gallery,
// which has no stable URI this app can read back.
export async function saveReceiptPhoto(
  mode: ReceiptStorageMode,
  sourceUri: string
): Promise<string | null> {
  if (mode === 'none') return null;

  if (mode === 'device') {
    const permission = await MediaLibrary.requestPermissionsAsync();
    if (!permission.granted) return null;
    await MediaLibrary.saveToLibraryAsync(sourceUri);
    return null;
  }

  const directory = receiptsDirectory();
  if (!directory.exists) directory.create({ intermediates: true });
  const destination = new File(directory, `${Date.now()}.jpg`);
  await new File(sourceUri).copy(destination);
  return destination.uri;
}

export type SavedReceiptPhoto = {
  uri: string;
  lastModified: number | null;
};

/** Every photo currently kept in the app's own storage, newest first. */
export function listReceiptPhotos(): SavedReceiptPhoto[] {
  const directory = receiptsDirectory();
  if (!directory.exists) return [];

  return directory
    .list()
    .filter((entry): entry is File => entry instanceof File)
    .map((file) => ({ uri: file.uri, lastModified: file.lastModified }))
    .sort((a, b) => (b.lastModified ?? 0) - (a.lastModified ?? 0));
}

/** Whether a linked receipt photo can actually be opened on this device. A
 * photo saved on another phone (an expense in a shared category) or under the
 * app's old package name (before the Menoluotsi rename) has a URI that points
 * nowhere here. */
export function receiptPhotoExists(uri: string): boolean {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

/** Deletes one app-stored photo. Returns false instead of throwing when the
 * file can't be deleted (e.g. a permission or I/O error), so a caller going
 * through several isn't stopped by the first failure. */
export function deleteReceiptPhoto(uri: string): boolean {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
    return true;
  } catch (error) {
    console.warn('deleteReceiptPhoto:', error);
    return false;
  }
}

/** Of the given app-stored photos, the ones past the retention cutoff - a
 * photo with no known lastModified is never considered expired, since there's
 * no safe way to tell how old it actually is. */
export function expiredReceiptPhotos(
  photos: SavedReceiptPhoto[],
  retention: ReceiptRetention
): SavedReceiptPhoto[] {
  if (retention === 'forever') return [];

  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - RETENTION_MONTHS);
  const cutoffMs = cutoff.getTime();

  return photos.filter((photo) => photo.lastModified !== null && photo.lastModified < cutoffMs);
}
