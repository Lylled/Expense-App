import * as ImagePicker from 'expo-image-picker';

import { describeFunctionError } from '@/lib/edge-functions';
import type { FlatCategoryOption } from '@/components/category-dropdown.shared';
import { supabase } from '@/lib/supabase';

// A plain photo, not a cropped/deskewed scan: the AI model reads the whole
// image directly and copes with background and skew far better than the old
// OCR + row-reconstruction pipeline did, so the document scanner's slower
// edge-detection UI isn't worth it anymore. Quality is capped (not 1.0) to
// keep the resulting base64 payload - sent whole to the edge function below
// - reasonably small.
const IMAGE_QUALITY = 0.8;

// How many of the user's most recent expenses to send as category-guessing
// precedent (see dedupeHistory) - recent enough to be relevant, capped so
// the request stays a single bounded query regardless of account age.
const HISTORY_FETCH_LIMIT = 500;

// Caps dedupeHistory's output so the AI prompt doesn't grow unbounded as the
// user's expense history grows.
const HISTORY_DEDUPE_CAP = 150;

export type HistoryEntry = { description: string; categoryId: string };

// Keeps only the most recent entry per distinct product description (the AI
// prompt weighs these as precedent for category suggestions).
export function dedupeHistory(rows: { description: string | null; category_id: string }[]): HistoryEntry[] {
  const seen = new Set<string>();
  const result: HistoryEntry[] = [];
  for (const row of rows) {
    const description = row.description?.trim();
    if (!description) continue;
    const key = description.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ description, categoryId: row.category_id });
    if (result.length >= HISTORY_DEDUPE_CAP) break;
  }
  return result;
}

export async function fetchRecentExpenseHistory(): Promise<{ data: HistoryEntry[]; error: string | null }> {
  const { data, error } = await supabase
    .from('expenses')
    .select('description, category_id')
    .order('created_at', { ascending: false })
    .limit(HISTORY_FETCH_LIMIT);

  return { data: dedupeHistory(data ?? []), error: error?.message ?? null };
}

export type PickedReceiptImage = { uri: string; base64: string; mimeType: string };
export type PickReceiptImageResult =
  | { status: 'picked'; image: PickedReceiptImage }
  | { status: 'canceled' }
  | { status: 'error'; error: string };

/** Requests camera permission (if needed) and lets the user pick or shoot a
 * receipt photo. Pure I/O wrapper around expo-image-picker - no app state. */
export async function pickReceiptImage(source: 'camera' | 'library'): Promise<PickReceiptImageResult> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { status: 'error', error: 'Kameran käyttöoikeus puuttuu.' };
  }

  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({ quality: IMAGE_QUALITY, base64: true })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: IMAGE_QUALITY,
          base64: true,
        });

  if (result.canceled || !result.assets.length) return { status: 'canceled' };

  const asset = result.assets[0];
  if (!asset.base64) return { status: 'error', error: 'Kuvan lukeminen epäonnistui.' };

  return {
    status: 'picked',
    image: { uri: asset.uri, base64: asset.base64, mimeType: asset.mimeType ?? 'image/jpeg' },
  };
}

// price is null when the model gave none or an unreadable one - the row is
// still shown, for the user to fill in, rather than silently dropped.
export type AiParsedReceiptItem = { name: string; price: number | null; suggestedCategoryId: string | null };
export type AiParsedReceipt = {
  storeName: string | null;
  date: string | null;
  items: AiParsedReceiptItem[];
  total: number | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function optionalAmount(value: unknown): number | null {
  const amount = typeof value === 'string' ? Number(value.trim().replace(',', '.')) : value;
  return typeof amount === 'number' && Number.isFinite(amount) ? amount : null;
}

/** Checks the shape of parse-receipt's response, which is the model's JSON
 * passed through as-is: a schema is requested, but nothing guarantees the
 * model keeps to it. Wrongly typed fields become null (a price as text is
 * still read); a response without an item list at all is rejected. */
export function normalizeParsedReceipt(raw: unknown): AiParsedReceipt | null {
  if (!isRecord(raw) || !Array.isArray(raw.items)) return null;
  return {
    storeName: optionalString(raw.storeName),
    date: optionalString(raw.date),
    items: raw.items.filter(isRecord).map((item) => ({
      name: optionalString(item.name) ?? 'Tuote',
      price: optionalAmount(item.price),
      suggestedCategoryId: optionalString(item.suggestedCategoryId),
    })),
    total: optionalAmount(raw.total),
  };
}

export type RecognizeReceiptParams = {
  imageBase64: string;
  mimeType: string;
  categoryOptions: FlatCategoryOption[];
  history: HistoryEntry[];
};

/** Sends a receipt photo to the parse-receipt edge function. Never throws -
 * network/edge-function failures come back as a regular error result. */
export async function recognizeReceipt(
  params: RecognizeReceiptParams
): Promise<{ status: 'ok'; data: AiParsedReceipt } | { status: 'error'; error: string }> {
  const { data, error } = await supabase.functions.invoke<unknown>('parse-receipt', {
    body: {
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
      categories: params.categoryOptions,
      history: params.history,
    },
  });

  if (error || !data) {
    return { status: 'error', error: error ? await describeFunctionError(error) : 'Kuitin lukeminen epäonnistui.' };
  }
  const receipt = normalizeParsedReceipt(data);
  if (!receipt) return { status: 'error', error: 'Kuitin tietoja ei saatu luettua. Yritä uudelleen.' };
  return { status: 'ok', data: receipt };
}
