import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { flattenCategories } from '@/components/category-dropdown.shared';
import { PageBack } from '@/components/page-back';
import { ReceiptPicker } from '@/components/receipt/receipt-picker';
import { ReceiptReview } from '@/components/receipt/receipt-review';
import { hasCategoryId, useReviewItems } from '@/components/receipt/use-review-items';
import { StatusMessage } from '@/components/status-message';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useOwnerNames } from '@/hooks/use-owner-names';
import { useAuth } from '@/hooks/use-auth';
import { readPersistedChoice } from '@/hooks/use-persisted-choice';
import { usePageColumn } from '@/hooks/use-page-column';
import { useWideLayout } from '@/hooks/use-wide-layout';
import {
  decorateWithOwnerNames,
  fetchCategories,
  groupByParent,
  pickableCategories,
  type Category,
} from '@/lib/categories';
import { addExpenses, formatAmountInput, parseAmountInput, parseFinnishDate, todayAsFinnishDate } from '@/lib/expenses';
import {
  deleteReceiptPhoto,
  RECEIPT_STORAGE_MODES,
  RECEIPT_STORAGE_STORAGE_KEY,
  saveReceiptPhoto,
} from '@/lib/receipt-storage';
import { fetchRecentExpenseHistory, pickReceiptImage, recognizeReceipt, type HistoryEntry } from '@/lib/receipt-scan';

type Status = 'idle' | 'scanning' | 'recognizing' | 'reviewing' | 'saving' | 'error';

export default function ReceiptScanScreen() {
  const pageColumn = usePageColumn({ includesGutter: true });
  // Wide web: a left-aligned page under the site header; on a phone the
  // picker screen stays centered.
  const wide = useWideLayout();
  const centerText = wide ? undefined : styles.centerText;
  const { session } = useAuth();

  const [categories, setCategories] = useState<Category[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [storeName, setStoreName] = useState<string | null>(null);
  const [dateText, setDateText] = useState(todayAsFinnishDate());
  const review = useReviewItems();
  const { items } = review;
  const [status, setStatus] = useState<Status>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    // Recent purchases, newest first - sent along with the scan so the AI
    // can suggest "same product -> same category as last time", weighed
    // above guessing from category names alone.
    Promise.all([fetchCategories(), fetchRecentExpenseHistory()]).then(([categoriesResult, historyResult]) => {
      if (categoriesResult.error) setErrorMessage(categoriesResult.error);
      else setCategories(categoriesResult.data);

      if (historyResult.error) setErrorMessage(historyResult.error);
      else setHistory(historyResult.data);
    });
  }, []);

  const ownerNames = useOwnerNames(categories, session?.user.id);

  // Archived categories are offered neither to the AI (categoryOptions
  // below) nor to the human picker - excluded once here, upstream of both.
  const activeCategories = useMemo(() => pickableCategories(categories), [categories]);

  // Kept separate from `grouped` (sent to the AI as-is, for the merchant ->
  // category match) - this is only for the human-facing picker and result
  // label below, where a category shared with the caller needs its
  // owner's name to tell it apart from the caller's own same-named one.
  const grouped = useMemo(() => groupByParent(activeCategories), [activeCategories]);
  const displayGrouped = useMemo(() => {
    if (!session) return grouped;
    return groupByParent(decorateWithOwnerNames(activeCategories, session.user.id, ownerNames));
  }, [activeCategories, grouped, session, ownerNames]);

  async function handlePickImage(source: 'camera' | 'library') {
    setStatus('scanning');

    const picked = await pickReceiptImage(source);
    if (picked.status === 'canceled') {
      setStatus('idle');
      return;
    }
    if (picked.status === 'error') {
      setErrorMessage(picked.error);
      setStatus('error');
      return;
    }

    setPhotoUri(picked.image.uri);
    setStatus('recognizing');

    const categoryOptions = flattenCategories(grouped);
    const recognized = await recognizeReceipt({
      imageBase64: picked.image.base64,
      mimeType: picked.image.mimeType,
      categoryOptions,
      history,
    });

    if (recognized.status === 'error') {
      setErrorMessage(recognized.error);
      setStatus('error');
      return;
    }

    const validCategoryIds = new Set(categoryOptions.map((option) => option.id));
    const data = recognized.data;

    setStoreName(data.storeName);
    setDateText(data.date ?? todayAsFinnishDate());
    review.reset(
      data.items.map((item, index) => ({
        key: String(index),
        name: item.name,
        priceText: item.price === null ? '' : formatAmountInput(item.price),
        categoryId:
          item.suggestedCategoryId && validCategoryIds.has(item.suggestedCategoryId) ? item.suggestedCategoryId : null,
        checked: true,
      }))
    );
    setStatus('reviewing');
  }

  function handleReset() {
    setPhotoUri(null);
    setStoreName(null);
    setDateText(todayAsFinnishDate());
    review.reset();
    setErrorMessage('');
    setStatus('idle');
  }

  async function handleSave() {
    setErrorMessage('');

    if (items.length === 0) {
      setErrorMessage('Ei tallennettavia rivejä.');
      return;
    }

    const isoDate = parseFinnishDate(dateText);
    if (!isoDate) {
      setErrorMessage('Päivämäärä pitää olla muodossa pp.kk.vvvv.');
      return;
    }

    if (!items.every(hasCategoryId)) {
      setErrorMessage('Valitse luokka jokaiselle riville.');
      return;
    }

    const amounts = items.map((item) => parseAmountInput(item.priceText));
    if (amounts.some((amount) => amount === null)) {
      setErrorMessage('Jonkin rivin summa ei kelpaa – tarkista rivien summat.');
      return;
    }

    if (!session || !photoUri) return;

    setStatus('saving');

    // The photo is kept only now that the expenses are actually being saved
    // - not when it was picked, which left a copy behind for every scan the
    // user then abandoned. The setting is read from storage here rather than
    // from a hook's state, which could still hold its default.
    const storageMode = await readPersistedChoice(RECEIPT_STORAGE_STORAGE_KEY, RECEIPT_STORAGE_MODES, 'none');
    const receiptPhotoUri = storageMode === 'app' ? await saveReceiptPhoto('app', photoUri).catch(() => null) : null;

    const error = await addExpenses(
      items.map((item, index) => ({
        user_id: session.user.id,
        category_id: item.categoryId,
        amount: amounts[index]!,
        description: item.name.trim(),
        expense_date: isoDate,
        receipt_photo_uri: receiptPhotoUri,
      }))
    );

    if (error) {
      if (receiptPhotoUri) deleteReceiptPhoto(receiptPhotoUri);
      setErrorMessage(error);
      setStatus('reviewing');
      return;
    }

    // The phone's gallery can't be undone from here, so it only gets the
    // photo once the expenses are safely saved.
    if (storageMode === 'device') await saveReceiptPhoto('device', photoUri).catch(() => null);
    router.back();
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={[styles.safeArea, wide && styles.alignStart, pageColumn]}>
        <PageBack title={Platform.OS === 'web' ? 'Lataa kuitin kuva' : 'Kuvaa kuitti'} />

        {!photoUri && (
          <ReceiptPicker
            wide={wide}
            isPicking={status === 'scanning'}
            errorMessage={status === 'error' ? errorMessage : null}
            centerText={centerText}
            onPick={handlePickImage}
          />
        )}

        {photoUri && (
          // The rows' name and price fields stay above the keyboard.
          <KeyboardAvoidingView style={styles.keyboardAvoiding} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ScrollView contentContainerStyle={styles.resultScroll} keyboardShouldPersistTaps="handled">
              <Image source={{ uri: photoUri }} style={styles.preview} contentFit="contain" />

              {status === 'recognizing' && (
                <>
                  <ActivityIndicator />
                  <ThemedText type="small" themeColor="textSecondary" style={centerText}>
                    Tekoäly lukee kuittia…
                  </ThemedText>
                </>
              )}
              {status === 'error' && (
                <StatusMessage type="default" message={`Virhe: ${errorMessage}`} style={centerText} />
              )}

              {(status === 'reviewing' || status === 'saving') && (
                <ReceiptReview
                  storeName={storeName}
                  dateText={dateText}
                  onChangeDate={setDateText}
                  review={review}
                  categories={displayGrouped}
                  errorMessage={errorMessage}
                  isSaving={status === 'saving'}
                  centerText={centerText}
                  onSave={handleSave}
                  onReset={handleReset}
                />
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </SafeAreaView>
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
    alignItems: 'center',
    gap: Spacing.three,
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
  },
  alignStart: {
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
  centerText: {
    textAlign: 'center',
  },
  keyboardAvoiding: {
    flex: 1,
    alignSelf: 'stretch',
  },
  resultScroll: {
    gap: Spacing.three,
    alignItems: 'stretch',
    width: '100%',
    paddingBottom: Spacing.six,
  },
  preview: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: Spacing.three,
  },
});
