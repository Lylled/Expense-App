import { StyleSheet, TextInput, View } from 'react-native';

import { IconButton } from '@/components/icon-button';
import { SelectDropdown } from '@/components/select-dropdown';
import { ThemedText } from '@/components/themed-text';
import { Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatPeriodLabel, type DateRange, type PeriodKind } from '@/lib/period';

const PERIOD_LABELS: Record<PeriodKind, string> = {
  week: 'Viikko',
  month: 'Kuukausi',
  year: 'Vuosi',
  custom: 'Mukautettu',
  allTime: 'Koko aika',
};

type PeriodControlsProps = {
  periodKind: PeriodKind;
  range: DateRange | null;
  onSelectKind: (kind: PeriodKind) => void;
  onStep: (direction: 1 | -1) => void;
  customStartText: string;
  customEndText: string;
  onChangeCustomStart: (text: string) => void;
  onChangeCustomEnd: (text: string) => void;
  wide: boolean;
};

/** Koosteet's period choice: the kind of period, then either previous/next
 * arrows (week, month, year), two date fields (custom), or nothing to step
 * through (all time). */
export function PeriodControls({
  periodKind,
  range,
  onSelectKind,
  onStep,
  customStartText,
  customEndText,
  onChangeCustomStart,
  onChangeCustomEnd,
  wide,
}: PeriodControlsProps) {
  const theme = useTheme();

  return (
    <View style={wide ? styles.controlsWide : styles.controls}>
      <SelectDropdown
        options={(Object.keys(PERIOD_LABELS) as PeriodKind[]).map((kind) => ({ value: kind, label: PERIOD_LABELS[kind] }))}
        selectedValue={periodKind}
        onSelect={(value) => onSelectKind(value as PeriodKind)}
      />

      {periodKind === 'allTime' ? (
        <View style={styles.navRow}>
          <ThemedText type="smallBold">Koko aika</ThemedText>
        </View>
      ) : periodKind !== 'custom' ? (
        <View style={styles.navRow}>
          <IconButton icon="chevronLeft" onPress={() => onStep(-1)} accessibilityLabel="Edellinen ajanjakso" />
          <ThemedText type="smallBold">{range ? formatPeriodLabel(periodKind, range) : ''}</ThemedText>
          <IconButton icon="chevronRight" onPress={() => onStep(1)} accessibilityLabel="Seuraava ajanjakso" />
        </View>
      ) : (
        <View style={styles.customRangeRow}>
          <TextInput
            style={[TextFieldStyle, inputColors(theme), styles.customDateInput]}
            placeholder="Alku pp.kk.vvvv"
            placeholderTextColor={theme.textTertiary}
            accessibilityLabel="Alkupäivä"
            value={customStartText}
            onChangeText={onChangeCustomStart}
          />
          <TextInput
            style={[TextFieldStyle, inputColors(theme), styles.customDateInput]}
            placeholder="Loppu pp.kk.vvvv"
            placeholderTextColor={theme.textTertiary}
            accessibilityLabel="Loppupäivä"
            value={customEndText}
            onChangeText={onChangeCustomEnd}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  controls: {
    gap: Spacing.three,
  },
  // Wide web: the period picker and the previous/next stepper side by side,
  // in a measure that keeps the arrows near their label.
  controlsWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    maxWidth: 640,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.two,
  },
  customRangeRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  customDateInput: {
    flex: 1,
  },
});
