// Web build of receipt-storage: neither expo-file-system's app-storage
// directory nor expo-media-library (no web implementation at all - it
// throws just by being imported) are usable here, and there's no web
// equivalent of either "sovelluksen muisti" or the phone's gallery to save
// a picked receipt photo into. These are no-ops so other modules (Asetukset,
// the picker constants) can import this file uniformly across platforms.

export type ReceiptStorageMode = 'none' | 'app' | 'device';

export const RECEIPT_STORAGE_MODES: readonly ReceiptStorageMode[] = ['none', 'app', 'device'];
export const RECEIPT_STORAGE_STORAGE_KEY = 'receipt-storage-mode';

export const RECEIPT_STORAGE_LABELS: Record<ReceiptStorageMode, string> = {
  none: 'Ei tallenneta',
  app: 'Sovelluksen muisti',
  device: 'Laitteen muisti',
};

export type ReceiptRetention = '24months' | 'forever';

export const RECEIPT_RETENTION_MODES: readonly ReceiptRetention[] = ['24months', 'forever'];
export const RECEIPT_RETENTION_STORAGE_KEY = 'receipt-retention-mode';

export const RECEIPT_RETENTION_LABELS: Record<ReceiptRetention, string> = {
  '24months': '24 kuukautta',
  forever: 'Ikuisesti',
};

export async function saveReceiptPhoto(
  _mode: ReceiptStorageMode,
  _sourceUri: string
): Promise<string | null> {
  return null;
}

export type SavedReceiptPhoto = {
  uri: string;
  lastModified: number | null;
};

export function listReceiptPhotos(): SavedReceiptPhoto[] {
  return [];
}

// A photo linked on a phone lives in that phone's app storage, never here.
export function receiptPhotoExists(_uri: string): boolean {
  return false;
}

export function deleteReceiptPhoto(_uri: string): boolean {
  // Nothing to delete - see the file header comment.
  return true;
}

export function expiredReceiptPhotos(
  _photos: SavedReceiptPhoto[],
  _retention: ReceiptRetention
): SavedReceiptPhoto[] {
  return [];
}
