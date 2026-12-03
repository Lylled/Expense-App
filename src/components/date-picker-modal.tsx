import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconButton } from '@/components/icon-button';
import { Spacing } from '@/constants/theme';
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

export function DatePickerModal({ visible, value, onSelect, onClose }: DatePickerModalProps) {
  const theme = useTheme();
  const initial = value ? new Date(`${value}T00:00:00`) : new Date();
  const [viewYear, setViewYear] = useState(initial.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial.getMonth());

  const weeks = useMemo(() => {
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const leadingBlanks = mondayFirstWeekday(new Date(viewYear, viewMonth, 1));

    const cells: (number | null)[] = [
      ...Array(leadingBlanks).fill(null),
      ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
    ];
    while (cells.length % 7 !== 0) cells.push(null);

    const result: (number | null)[][] = [];
    for (let index = 0; index < cells.length; index += 7) result.push(cells.slice(index, index + 7));
    return result;
  }, [viewYear, viewMonth]);

  function shiftMonth(delta: number) {
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    setViewMonth(nextMonth);
    setViewYear(nextYear);
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sulje"
        style={styles.backdrop}
        onPress={onClose}/>
      <View style={styles.centerWrap}>
        <ThemedView type="surface" style={styles.sheet}>
          <View style={styles.headerRow}>
            <IconButton
              icon="chevronLeft"
              onPress={() => shiftMonth(-1)}
              accessibilityLabel="Edellinen kuukausi"
            />
            <ThemedText type="smallBold">
              {MONTH_LABELS[viewMonth]} {viewYear}
            </ThemedText>
            <IconButton
              icon="chevronRight"
              onPress={() => shiftMonth(1)}
              accessibilityLabel="Seuraava kuukausi"
            />
          </View>

          <View style={styles.weekRow}>
            {WEEKDAY_LABELS.map((label) => (
              <ThemedText
                key={label}
                type="small"
                themeColor="textSecondary"
                style={styles.dayCell}>
                {label}
              </ThemedText>
            ))}
          </View>

          {weeks.map((week, weekIndex) => (
            <View key={weekIndex} style={styles.weekRow}>
              {week.map((day, dayIndex) => {
                if (day === null) return <View key={dayIndex} style={styles.dayCell} />;
                const iso = toIso(viewYear, viewMonth, day);
                const isSelected = iso === value;
                return (
                  <Pressable
                    accessibilityRole="button"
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
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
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
