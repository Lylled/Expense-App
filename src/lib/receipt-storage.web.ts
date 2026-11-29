// Web build of receipt-storage: neither expo-file-system's app-storage
// directory nor expo-media-library (no web implementation at all - it
// throws just by being imported) are usable here, but nothing on web can
// actually produce a sourceUri to save in the first place - the receipt
// scan screen shows an "unsupported on web" message before ever reaching
// the camera. These are no-ops so other modules (Asetukset, the picker
// constants) can import this file uniformly across platforms.

export type ReceiptStorageMode = 'none' | 'app' | 'device';

export const RECEIPT_STORAGE_MODES: readonly ReceiptStorageMode[] = ['none', 'app', 'device'];
export const RECEIPT_STORAGE_STORAGE_KEY = 'receipt-storage-mode';

export const RECEIPT_STORAGE_LABELS: Record<ReceiptStorageMode, string> = {
  none: 'Ei tallenneta',
  app: 'Sovelluksen muisti',
  device: 'Puhelimen muisti',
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

export function deleteReceiptPhoto(_uri: string): void {
  // Nothing to delete - see the file header comment.
}
