import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { sheetStyles } from '@/components/categories/sheet.styles';
import { DatePickerModal } from '@/components/date-picker-modal';
import { StatusMessage } from '@/components/status-message';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { archiveCategory, type Category } from '@/lib/categories';
import { isoDateToFinnish, todayAsIsoDate } from '@/lib/expenses';

type ArchiveCategoryModalProps = {
  // Null keeps the sheet closed. Give the component a `key` of the
  // category's id so the date and message start fresh for every category.
  category: Category | null;
  onClose: () => void;
  onArchived: () => void;
};

/** Luokat's archive sheet: archive a category's whole history (hidden
 * everywhere), or only from a chosen date on (earlier expenses still count). */
export function ArchiveCategoryModal({ category, onClose, onArchived }: ArchiveCategoryModalProps) {
  const theme = useTheme();
  const [fromDate, setFromDate] = useState(todayAsIsoDate);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [message, setMessage] = useState('');

  // archivedFrom null archives the whole history (mode 1); a date archives
  // only from that point on (mode 2) - see archiveCategory's own doc comment.
  async function handleArchive(archivedFrom: string | null) {
    if (!category) return;
    const error = await archiveCategory(category.id, archivedFrom);
    if (error) {
      setMessage(error);
      return;
    }
    onArchived();
  }

  return (
    <>
      <Modal visible={category !== null} animationType="slide" transparent onRequestClose={onClose}>
        <Pressable accessibilityRole="button" style={sheetStyles.backdrop} onPress={onClose} />
        <ThemedView type="surface" style={sheetStyles.sheet}>
          <ThemedText type="smallBold">Arkistoi luokka &quot;{category?.name}&quot;</ThemedText>

          <Pressable accessibilityRole="button" onPress={() => handleArchive(null)} style={styles.option}>
            <ThemedText type="smallBold">Koko historia</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Luokka ja sen aiemmatkin menot katoavat kokonaan näkyvistä.
            </ThemedText>
          </Pressable>

          <View style={styles.option}>
            <ThemedText type="smallBold">Tietystä päivästä alkaen</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Luokka ja sen menot näkyvät yhä Koosteissa ennen tätä päivää, mutta ei enää sen jälkeen
              eikä uusille menoille.
            </ThemedText>
            <Pressable accessibilityRole="button" onPress={() => setIsDatePickerOpen(true)}>
              <View style={[TextFieldStyle, inputColors(theme)]}>
                <ThemedText type="small">{isoDateToFinnish(fromDate)}</ThemedText>
              </View>
            </Pressable>
            <Button
              label="Arkistoi tästä päivästä alkaen"
              size="compact"
              onPress={() => handleArchive(fromDate)}
            />
          </View>

          <StatusMessage message={message} />

          <Pressable accessibilityRole="button" onPress={onClose} style={sheetStyles.closeButton}>
            <ThemedText type="smallBold">Peruuta</ThemedText>
          </Pressable>
        </ThemedView>
      </Modal>

      <DatePickerModal
        visible={isDatePickerOpen}
        value={fromDate}
        onSelect={setFromDate}
        onClose={() => setIsDatePickerOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  option: {
    gap: Spacing.one,
  },
});
