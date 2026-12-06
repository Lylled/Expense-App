import { Linking } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { SettingsPage, settingsStyles } from '@/components/settings-page';

const FEEDBACK_EMAIL = 'liinamaalyydi@gmail.com';

export default function FeedbackScreen() {
  return (
    <SettingsPage title="Anna palautetta">
      <ThemedView type="surface" style={settingsStyles.section}>
        <ThemedText type="small" themeColor="textSecondary">
          Huomasitko virheen sovelluksen toiminnassa, tai keksitkö toiminnon, joka puuttuu? Ota
          yhteyttä sähköpostitse – jokainen viesti luetaan.
        </ThemedText>
        <Button
          label={FEEDBACK_EMAIL}
          size="compact"
          onPress={() => Linking.openURL(`mailto:${FEEDBACK_EMAIL}`)}
        />
      </ThemedView>
    </SettingsPage>
  );
}

