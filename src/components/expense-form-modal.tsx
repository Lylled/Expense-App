import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { Button } from '@/components/button';
import { CategorySearchPicker } from '@/components/category-search-picker';
import { Checkbox } from '@/components/checkbox';
import { ChipSelect } from '@/components/chip-select';
import { DatePickerModal } from '@/components/date-picker-modal';
import { StatusMessage } from '@/components/status-message';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BackdropStyle, Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { decorateWithOwnerNames, groupByParent, pickableCategories, type Category } from '@/lib/categories';
import {
  AMOUNT_RANGE_MESSAGE,
  formatAmountInput,
  isoDateToFinnish,
  parseAmountInput,
  parseFinnishDate,
  todayAsFinnishDate,
  type ExpenseWithCategory,
} from '@/lib/expenses';
import { RECURRING_FREQUENCIES, RECURRING_FREQUENCY_LABELS, type RecurringFrequency } from '@/lib/recurring-expenses';

export type ExpenseFormValues = {
  category_id: string;
  amount: number;
  description: string | null;
  expense_date: string;
};

type ExpenseFormModalProps = {
  // The expense being edited, or null for a new one. Render the component
  // only while the form is open: its fields start from this every time.
  expense: ExpenseWithCategory | null;
  categories: Category[];
  ownerNames: Map<string, string>;
  userId: string;
  // An error from saving, shown under the fields.
  saveError: string;
  // A save in flight: the button shows it and takes no second tap.
  isSaving?: boolean;
  onSubmit: (values: ExpenseFormValues, recurrence: RecurringFrequency | null) => void;
  onClose: () => void;
};

/** Menot's add/edit expense dialog: amount, description, date, category,
 * and - for a new expense - whether it repeats. Validates the fields; the
 * screen does the saving. */
export function ExpenseFormModal({
  expense,
  categories,
  ownerNames,
  userId,
  saveError,
  isSaving = false,
  onSubmit,
  onClose,
}: ExpenseFormModalProps) {
  const theme = useTheme();
  const [amount, setAmount] = useState(expense ? formatAmountInput(expense.amount) : '');
  const [description, setDescription] = useState(expense?.description ?? '');
  const [dateText, setDateText] = useState(expense ? isoDateToFinnish(expense.expense_date) : todayAsFinnishDate());
  const [categoryId, setCategoryId] = useState<string | null>(expense?.category_id ?? null);
  const [isRecurring, setIsRecurring] = useState(false);
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [validationError, setValidationError] = useState('');

  // Archived categories aren't offered - except the one the edited expense
  // already has, so its picker still shows the real name. Names carry their
  // owner, so a shared "Koti" and the caller's own can be told apart.
  const grouped = useMemo(
    () => groupByParent(decorateWithOwnerNames(pickableCategories(categories, categoryId), userId, ownerNames)),
    [categories, categoryId, userId, ownerNames]
  );

  function handleSubmit() {
    setValidationError('');
    const amountValue = parseAmountInput(amount);
    if (amountValue === null) {
      setValidationError(AMOUNT_RANGE_MESSAGE);
      return;
    }
    const isoDate = parseFinnishDate(dateText);
    if (!isoDate) {
      setValidationError('Päivämäärä pitää olla muodossa pp.kk.vvvv.');
      return;
    }
    if (!categoryId) {
      setValidationError('Valitse luokka.');
      return;
    }
    onSubmit(
      {
        category_id: categoryId,
        amount: amountValue,
        description: description.trim() || null,
        expense_date: isoDate,
      },
      !expense && isRecurring ? frequency : null
    );
  }

  const message = validationError || saveError;

  return (
    <>
      <Modal visible transparent animationType="slide" onRequestClose={onClose}>
        <View style={styles.backdrop} />
        {/* The form moves up with the keyboard and scrolls when it doesn't
            fit above it; a tap on the dimmed area around it still closes. */}
        <KeyboardAvoidingView style={styles.keyboardAvoiding} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sulje"
              style={StyleSheet.absoluteFill}
              onPress={onClose}
            />
            <ThemedView type="surface" style={styles.form}>
              <ThemedText type="smallBold" style={styles.centerText} accessibilityRole="header">
                {expense ? 'Muokkaa menoa' : 'Uusi meno'}
              </ThemedText>

              <TextInput
                style={[TextFieldStyle, inputColors(theme)]}
                placeholder="Summa (€)"
                placeholderTextColor={theme.textTertiary}
                accessibilityLabel="Summa euroina"
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={setAmount}
                onSubmitEditing={handleSubmit}
              />
              <TextInput
                style={[TextFieldStyle, inputColors(theme)]}
                placeholder="Kuvaus (valinnainen)"
                placeholderTextColor={theme.textTertiary}
                accessibilityLabel="Kuvaus"
                value={description}
                onChangeText={setDescription}
                onSubmitEditing={handleSubmit}
              />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Päivämäärä: ${dateText}`}
                onPress={() => setIsDatePickerOpen(true)}>
                <View style={[TextFieldStyle, inputColors(theme), styles.dateField]}>
                  <ThemedText>{dateText}</ThemedText>
                </View>
              </Pressable>

              <CategorySearchPicker categories={grouped} selectedCategoryId={categoryId} onSelect={setCategoryId} />

              {!expense && (
                <>
                  <Checkbox
                    checked={isRecurring}
                    onToggle={() => setIsRecurring((current) => !current)}
                    accessibilityLabel="Toistuva meno"
                    label="Toistuva meno"
                  />
                  {isRecurring && (
                    <ChipSelect
                      options={RECURRING_FREQUENCIES.map((value) => ({
                        value,
                        label: RECURRING_FREQUENCY_LABELS[value],
                      }))}
                      selectedValue={frequency}
                      onSelect={setFrequency}
                    />
                  )}
                </>
              )}

              <StatusMessage message={message} style={styles.centerText} />

              <View style={styles.actions}>
                <Button
                  label={expense ? 'Tallenna muutokset' : 'Lisää meno'}
                  size="compact"
                  onPress={handleSubmit}
                  loading={isSaving}
                />
                <Pressable accessibilityRole="button" onPress={onClose}>
                  <ThemedText type="small">Peruuta</ThemedText>
                </Pressable>
              </View>
            </ThemedView>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <DatePickerModal
        visible={isDatePickerOpen}
        value={parseFinnishDate(dateText)}
        onSelect={(iso) => setDateText(isoDateToFinnish(iso))}
        onClose={() => setIsDatePickerOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: BackdropStyle,
  keyboardAvoiding: {
    flex: 1,
  },
  wrap: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  form: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.three,
    maxWidth: 480,
    width: '100%',
  },
  centerText: {
    textAlign: 'center',
  },
  dateField: {
    alignSelf: 'stretch',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
});
