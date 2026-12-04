import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconButton } from '@/components/icon-button';
import { BackdropStyle, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type DatePickerModalProps = {
  visible: boolean;
  // ISO yyyy-mm-dd of the date to highlight as selected, or null.
  value: string | null;
  onSelect: (isoDate: string) => void;
  onClose: () => void;
};

const WEEKDAY_LABELS = ['Ma', 'Ti', 'Ke', 'To', 'Pe', 'La', 'Su'];
const MONTH_LABELS = [
  'Tammikuu',
  'Helmikuu',
  'Maaliskuu',
  'Huhtikuu',
  'Toukokuu',
  'Kesäkuu',
  'Heinäkuu',
  'Elokuu',
  'Syyskuu',
  'Lokakuu',
  'Marraskuu',
  'Joulukuu',
];

function toIso(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// Monday-first weekday index (0 = Monday .. 6 = Sunday), matching WEEKDAY_LABELS.
function mondayFirstWeekday(date: Date): number {
  return (date.getDay() + 6) % 7;
}

// Month names as they follow a day number ("5. joulukuuta 2026") - for each
// day's screen reader label.
const MONTH_PARTITIVES = MONTH_LABELS.map((label) => `${label.toLowerCase()}ta`);

export function DatePickerModal({ visible, value, onSelect, onClose }: DatePickerModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Sulje" style={styles.backdrop} onPress={onClose} />
      {/* Mounted only while open, and keyed on the value: the month shown
          starts from the current value every time the picker opens, not from
          whatever it showed the first time (the modal itself stays mounted). */}
      {visible && <Calendar key={value ?? 'none'} value={value} onSelect={onSelect} onClose={onClose} />}
    </Modal>
  );
}

function Calendar({ value, onSelect, onClose }: Omit<DatePickerModalProps, 'visible'>) {
  const theme = useTheme();
  const [view, setView] = useState(() => {
    const initial = value ? new Date(`${value}T00:00:00`) : new Date();
    return { year: initial.getFullYear(), month: initial.getMonth() };
  });

  const weeks = useMemo(() => {
    const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
    const leadingBlanks = mondayFirstWeekday(new Date(view.year, view.month, 1));

    const cells: (number | null)[] = [
      ...Array(leadingBlanks).fill(null),
      ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
    ];
    while (cells.length % 7 !== 0) cells.push(null);

    const result: (number | null)[][] = [];
    for (let index = 0; index < cells.length; index += 7) result.push(cells.slice(index, index + 7));
    return result;
  }, [view]);

  function shiftMonth(delta: number) {
    setView((current) => {
      const shifted = new Date(current.year, current.month + delta, 1);
      return { year: shifted.getFullYear(), month: shifted.getMonth() };
    });
  }

  return (
    <View style={styles.centerWrap}>
      <ThemedView type="surface" style={styles.sheet}>
        <View style={styles.headerRow}>
          <IconButton icon="chevronLeft" onPress={() => shiftMonth(-1)} accessibilityLabel="Edellinen kuukausi" />
          <ThemedText type="smallBold" accessibilityRole="header">
            {MONTH_LABELS[view.month]} {view.year}
          </ThemedText>
          <IconButton icon="chevronRight" onPress={() => shiftMonth(1)} accessibilityLabel="Seuraava kuukausi" />
        </View>

        <View style={styles.weekRow}>
          {WEEKDAY_LABELS.map((label) => (
            <ThemedText key={label} type="small" themeColor="textSecondary" style={styles.dayCell}>
              {label}
            </ThemedText>
          ))}
        </View>

        {weeks.map((week, weekIndex) => (
          <View key={weekIndex} style={styles.weekRow}>
            {week.map((day, dayIndex) => {
              if (day === null) return <View key={dayIndex} style={styles.dayCell} />;
              const iso = toIso(view.year, view.month, day);
              const isSelected = iso === value;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${day}. ${MONTH_PARTITIVES[view.month]} ${view.year}`}
                  accessibilityState={{ selected: isSelected }}
                  key={dayIndex}
                  onPress={() => {
                    onSelect(iso);
                    onClose();
                  }}
                  style={[styles.dayCell, isSelected && { backgroundColor: theme.backgroundSelected }]}>
                  <ThemedText type="small">{day}</ThemedText>
                </Pressable>
              );
            })}
          </View>
        ))}

        <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
          <ThemedText type="smallBold">Sulje</ThemedText>
        </Pressable>
      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: BackdropStyle,
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    pointerEvents: 'box-none',
  },
  sheet: {
    borderRadius: Spacing.three,
    padding: Spacing.four,
    gap: Spacing.two,
    maxWidth: 360,
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.two,
    marginBottom: Spacing.one,
  },
  weekRow: {
    flexDirection: 'row',
  },
  dayCell: {
    flex: 1,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Spacing.two,
  },
  closeButton: {
    alignItems: 'center',
    paddingTop: Spacing.two,
  },
});
