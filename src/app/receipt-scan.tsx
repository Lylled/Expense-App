import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { findSelectedName, flattenCategories } from '@/components/category-dropdown.shared';
import { CategorySearchPicker } from '@/components/category-search-picker';
import { Checkbox } from '@/components/checkbox';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconButton } from '@/components/icon-button';
import { MaxContentWidth, Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { usePersistedChoice } from '@/hooks/use-persisted-choice';
import { useTheme } from '@/hooks/use-theme';
import {
  decorateWithOwnerNames,
  fetchCategories,
  foreignOwnerIds,
  groupByParent,
  pickableCategories,
  type Category,
} from '@/lib/categories';
import { parseAmountInput, parseFinnishDate, todayAsFinnishDate } from '@/lib/expenses';
import { fetchDisplayNames } from '@/lib/profile';
import { RECEIPT_STORAGE_MODES, RECEIPT_STORAGE_STORAGE_KEY, saveReceiptPhoto } from '@/lib/receipt-storage';
import {
  fetchRecentExpenseHistory,
  pickReceiptImage,
  recognizeReceipt,
  type HistoryEntry,
} from '@/lib/receipt-scan';
import { supabase } from '@/lib/supabase';

type Status = 'idle' | 'scanning' | 'recognizing' | 'reviewing' | 'saving' | 'error';

type ReviewItem = {
  key: string;
  name: string;
  priceText: string;
  categoryId: string | null;
  checked: boolean;
};

function hasCategoryId(item: ReviewItem): item is ReviewItem & { categoryId: string } {
  return item.categoryId !== null;
}

export default function ReceiptScanScreen() {
  const { session } = useAuth();
  const theme = useTheme();
  const [receiptStorageMode] = usePersistedChoice(
    RECEIPT_STORAGE_STORAGE_KEY,
    RECEIPT_STORAGE_MODES,
    'none'
  );

  const [categories, setCategories] = useState<Category[]>([]);
  const [ownerNames, setOwnerNames] = useState<Map<string, string>>(new Map());
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [receiptPhotoUri, setReceiptPhotoUri] = useState<string | null>(null);
  const [storeName, setStoreName] = useState<string | null>(null);
  const [dateText, setDateText] = useState(todayAsFinnishDate());
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [editingKeys, setEditingKeys] = useState<ReadonlySet<string>>(new Set());
  const [status, setStatus] = useState<Status>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    // Recent purchases, newest first - sent along with the scan so the AI
    // can suggest "same product -> same category as last time", weighed
    // above guessing from category names alone.
    Promise.all([fetchCategories(), fetchRecentExpenseHistory()]).then(
      ([categoriesResult, historyResult]) => {
        if (categoriesResult.error) setErrorMessage(categoriesResult.error);
        else setCategories(categoriesResult.data);

        if (historyResult.error) setErrorMessage(historyResult.error);
        else setHistory(historyResult.data);
      }
    );
  }, []);

  useEffect(() => {
    if (!session) return;
    const ownerIds = foreignOwnerIds(categories, session.user.id);
    if (ownerIds.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOwnerNames(new Map());
      return;
    }
    fetchDisplayNames(ownerIds).then(setOwnerNames);
  }, [categories, session]);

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

    // Kept independent of whether the AI read below succeeds - the user's
    // storage preference is about keeping a copy of the photo itself. Not
    // awaited, so it doesn't delay the scan; by the time the user actually
    // taps "Tallenna menot" (after reviewing the result), this has long
    // since resolved and receiptPhotoUri is ready to attach to the rows.
    saveReceiptPhoto(receiptStorageMode, picked.image.uri)
      .then(setReceiptPhotoUri)
      .catch(() => {});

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
    setItems(
      data.items.map((item, index) => ({
        key: String(index),
        name: item.name,
        priceText: item.price.toFixed(2).replace('.', ','),
        categoryId:
          item.suggestedCategoryId && validCategoryIds.has(item.suggestedCategoryId)
            ? item.suggestedCategoryId
            : null,
        checked: true,
      }))
    );
    setStatus('reviewing');
  }

  function handleReset() {
    setPhotoUri(null);
    setReceiptPhotoUri(null);
    setStoreName(null);
    setDateText(todayAsFinnishDate());
    setItems([]);
    setEditingKeys(new Set());
    setErrorMessage('');
    setStatus('idle');
  }

  // Assigns one category to every currently checked row at once - the
  // common case is that a whole receipt belongs to a single category.
  // For a mixed receipt: check the rows for category A, assign it, then
  // adjust which rows are checked to the rest and assign a different one.
  // Re-running this on an already-categorized row (checked again on its
  // own) simply overwrites it, which doubles as "fix a wrong category".
  // "checked" only drives this bulk assignment, nothing else - whether a
  // row ends up saved depends only on whether it has a category (below),
  // so leaving some rows unchecked after an assignment round never drops
  // them from the save.
  function assignCategoryToChecked(categoryId: string) {
    setItems((current) => current.map((item) => (item.checked ? { ...item, categoryId } : item)));
  }

  function removeItem(key: string) {
    setItems((current) => current.filter((item) => item.key !== key));
  }

  function setItemName(key: string, name: string) {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, name } : item)));
  }

  function setItemPriceText(key: string, priceText: string) {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, priceText } : item)));
  }

  function toggleItemChecked(key: string) {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, checked: !item.checked } : item))
    );
  }

  const allChecked = items.length > 0 && items.every((item) => item.checked);
  const checkedCount = items.filter((item) => item.checked).length;

  function toggleAllChecked() {
    const nextChecked = !allChecked;
    setItems((current) => current.map((item) => ({ ...item, checked: nextChecked })));
  }

  function toggleEditing(key: string) {
    setEditingKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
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
      setErrorMessage('Jonkin rivin summa ei kelpaa - tarkista rivien summat.');
      return;
    }

    if (!session) return;

    setStatus('saving');
    const { error } = await supabase.from('expenses').insert(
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
      setErrorMessage(error.message);
      setStatus('reviewing');
      return;
    }

    router.back();
  }

  const closeButton = (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.back()}
      style={styles.closeButton}
      hitSlop={Spacing.two}>
      <ThemedText type="link">Sulje</ThemedText>
    </Pressable>
  );

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {closeButton}

        {!photoUri && (
          <>
            <ThemedText type="subtitle">
              {Platform.OS === 'web' ? 'Lataa kuitin kuva' : 'Kuvaa kuitti'}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
              {Platform.OS === 'web'
                ? 'Lataa kuva kuitista niin, että koko kuitti näkyy kuvassa. Tekoäly lukee kuvan sellaisenaan, joten kuvaa ei tarvitse rajata tai suoristaa erikseen.'
                : 'Ota kuva kuitista tai valitse jo olemassa oleva kuva niin, että koko kuitti näkyy kuvassa. Tekoäly lukee kuvan sellaisenaan, joten kuvaa ei tarvitse rajata tai suoristaa erikseen.'}
            </ThemedText>

            <View style={styles.pickButtonsRow}>
              {Platform.OS !== 'web' && (
                <Pressable
                  accessibilityRole="button"
                  style={[styles.button, { backgroundColor: theme.backgroundElement }]}
                  onPress={() => handlePickImage('camera')}
                  disabled={status === 'scanning'}>
                  <ThemedText type="smallBold">Ota kuva</ThemedText>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                style={[styles.button, { backgroundColor: theme.backgroundElement }]}
                onPress={() => handlePickImage('library')}
                disabled={status === 'scanning'}>
                <ThemedText type="smallBold">
                  {Platform.OS === 'web' ? 'Lataa kuva kuitista' : 'Valitse kuvista'}
                </ThemedText>
              </Pressable>
            </View>

            {status === 'scanning' && <ActivityIndicator />}
            {status === 'error' && (
              <ThemedText style={styles.centerText}>Virhe: {errorMessage}</ThemedText>
            )}
          </>
        )}

        {photoUri && (
          <ScrollView contentContainerStyle={styles.resultScroll}>
            <Image source={{ uri: photoUri }} style={styles.preview} contentFit="contain" />

            {status === 'recognizing' && (
              <>
                <ActivityIndicator />
                <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                  Tekoäly lukee kuittia…
                </ThemedText>
              </>
            )}
            {status === 'error' && (
              <ThemedText style={styles.centerText}>Virhe: {errorMessage}</ThemedText>
            )}

            {(status === 'reviewing' || status === 'saving') && (
              <>
                {storeName !== null && storeName !== '' && (
                  <ThemedText type="smallBold">{storeName}</ThemedText>
                )}

                <TextInput
                  style={[TextFieldStyle, inputColors(theme)]}
                  placeholder="pp.kk.vvvv"
                  placeholderTextColor={theme.textTertiary}
                  value={dateText}
                  onChangeText={setDateText}
                />

                {items.length === 0 ? (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                    Tuotteita ei tunnistettu kuitilta.
                  </ThemedText>
                ) : (
                  <>
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: allChecked }}
                      onPress={toggleAllChecked}
                      style={styles.selectAllRow}>
                      <Checkbox
                        checked={allChecked}
                        onToggle={toggleAllChecked}
                        accessibilityLabel="Valitse kaikki"
                      />
                      <ThemedText type="small">Valitse kaikki</ThemedText>
                    </Pressable>

                    <CategorySearchPicker
                      categories={displayGrouped}
                      selectedCategoryId={null}
                      onSelect={assignCategoryToChecked}
                      triggerLabel={`Aseta luokka valituille (${checkedCount}/${items.length})`}
                    />

                    {items.map((item) => {
                      const isEditing = editingKeys.has(item.key);
                      const categoryName = item.categoryId
                        ? (findSelectedName(displayGrouped, item.categoryId) ?? 'Luokka poistettu')
                        : 'Ei luokkaa';
                      return (
                        <ThemedView key={item.key} type="surface" style={styles.itemCard}>
                          <View style={styles.itemHeaderRow}>
                            <Checkbox
                              checked={item.checked}
                              onToggle={() => toggleItemChecked(item.key)}
                              accessibilityLabel={`Valitse rivi: ${item.name}`}
                            />

                            {isEditing ? (
                              <>
                                <TextInput
                                  style={[TextFieldStyle, inputColors(theme), styles.itemNameInput]}
                                  value={item.name}
                                  onChangeText={(name) => setItemName(item.key, name)}
                                />
                                <TextInput
                                  style={[TextFieldStyle, inputColors(theme), styles.itemPriceInput]}
                                  keyboardType="decimal-pad"
                                  value={item.priceText}
                                  onChangeText={(priceText) => setItemPriceText(item.key, priceText)}
                                />
                              </>
                            ) : (
                              <>
                                <ThemedText
                                  type="smallBold"
                                  style={styles.itemNameText}
                                  numberOfLines={1}>
                                  {item.name}
                                </ThemedText>
                                <ThemedText type="smallBold">{item.priceText} €</ThemedText>
                              </>
                            )}

                            <IconButton
                              icon={isEditing ? 'check' : 'edit'}
                              onPress={() => toggleEditing(item.key)}
                              accessibilityLabel={
                                isEditing ? 'Vahvista muokkaus' : `Muokkaa riviä: ${item.name}`
                              }
                            />
                          </View>
                          <View style={styles.itemFooterRow}>
                            <ThemedText type="small" themeColor="textSecondary">
                              Luokka: {categoryName}
                            </ThemedText>
                            <IconButton
                              icon="delete"
                              onPress={() => removeItem(item.key)}
                              accessibilityLabel={`Poista rivi: ${item.name}`}
                            />
                          </View>
                        </ThemedView>
                      );
                    })}
                  </>
                )}

                {errorMessage !== '' && (
                  <ThemedText type="small" style={styles.centerText}>
                    {errorMessage}
                  </ThemedText>
                )}

                <Button
                  label="Tallenna menot"
                  style={styles.flexButton}
                  onPress={handleSave}
                  loading={status === 'saving'}
                />

                <Pressable

                  accessibilityRole="button"
                  style={[styles.button, { backgroundColor: theme.backgroundElement }]}
                  onPress={handleReset}>
                  <ThemedText type="smallBold">Valitse toinen kuva</ThemedText>
                </Pressable>
              </>
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flexButton: {
    flex: 1,
  },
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
  centerText: {
    textAlign: 'center',
  },
  closeButton: {
    alignSelf: 'flex-start',
  },
  pickButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  button: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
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
  selectAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  itemCard: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  itemHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  itemFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  itemNameText: {
    flex: 1,
  },
  itemNameInput: {
    flex: 1,
  },
  itemPriceInput: {
    width: 80,
  },
});
