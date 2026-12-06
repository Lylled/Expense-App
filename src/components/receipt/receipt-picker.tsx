import { ActivityIndicator, Platform, StyleSheet, View, type TextStyle } from 'react-native';

import { Button } from '@/components/button';
import { StatusMessage } from '@/components/status-message';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

type ReceiptPickerProps = {
  wide: boolean;
  isPicking: boolean;
  errorMessage: string | null;
  centerText: TextStyle | undefined;
  onPick: (source: 'camera' | 'library') => void;
};

/** The first step of a receipt scan: take or choose the photo. */
export function ReceiptPicker({ wide, isPicking, errorMessage, centerText, onPick }: ReceiptPickerProps) {
  return (
    <>
      <ThemedText type="subtitle">{Platform.OS === 'web' ? 'Lataa kuitin kuva' : 'Kuvaa kuitti'}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={centerText}>
        {Platform.OS === 'web'
          ? 'Lataa kuva kuitista niin, että koko kuitti näkyy kuvassa. Tekoäly lukee kuvan sellaisenaan, joten kuvaa ei tarvitse rajata tai suoristaa erikseen.'
          : 'Ota kuva kuitista tai valitse jo olemassa oleva kuva niin, että koko kuitti näkyy kuvassa. Tekoäly lukee kuvan sellaisenaan, joten kuvaa ei tarvitse rajata tai suoristaa erikseen.'}
      </ThemedText>

      <View style={[styles.pickButtonsRow, wide && styles.alignStart]}>
        {Platform.OS !== 'web' && (
          <Button
            label="Ota kuva"
            variant="secondary"
            size="compact"
            onPress={() => onPick('camera')}
            disabled={isPicking}
          />
        )}
        <Button
          label={Platform.OS === 'web' ? 'Lataa kuva kuitista' : 'Valitse kuvista'}
          variant="secondary"
          size="compact"
          onPress={() => onPick('library')}
          disabled={isPicking}
        />
      </View>

      {isPicking && <ActivityIndicator />}
      {errorMessage !== null && <StatusMessage type="default" message={`Virhe: ${errorMessage}`} style={centerText} />}
    </>
  );
}

const styles = StyleSheet.create({
  alignStart: {
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
  pickButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.three,
  },
});
