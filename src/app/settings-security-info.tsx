import { router } from 'expo-router';
import { Platform, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';

type InfoSection = {
  title: string;
  body: string;
};

const SECTIONS: InfoSection[] = [
  {
    title: 'Tietoturva osana kehitystä',
    body:
      'Tietoturva ei ole tähän sovellukseen jälkikäteen lisätty ominaisuus, vaan se on ollut mukana alusta asti jokaisen uuden toiminnon suunnittelussa. Koodi on käyty läpi erikseen ja huolellisesti nimenomaan tietoturvan näkökulmasta - ei vain sen kannalta, että ominaisuudet toimivat - ja sama ajattelutapa näkyy myös itse rakenteissa: esimerkiksi se, ettei kukaan pääse käsiksi toisen käyttäjän tietoihin, on varmistettu jo tietokannan tasolla, ei pelkästään näytöllä.',
  },
  {
    title: 'Salasanat',
    body:
      'Uutta salasanaa tarkistetaan tunnettuja tietovuotoja vastaan (Have I Been Pwned). Vain salasanan tiivisteestä (hash) lähetetään muutama ensimmäinen merkki - itse salasana ei koskaan lähde laitteesta mihinkään tämän tarkistuksen yhteydessä.',
  },
  {
    title: 'Kirjautuminen',
    body:
      'Kirjautumisen ja tilit hoitaa Supabase Auth. Salasanat eivät tallennu sovellukseen itseensä, ja kirjautumisistunto tallennetaan laitteen omaan suojattuun tallennustilaan (Android Keystore / iOS Keychain), ei selväkielisenä.',
  },
  {
    title: 'Sovelluksen lukitus',
    body:
      'Voit halutessasi lukita sovelluksen PIN-koodilla tai biometrisellä tunnistuksella (Asetukset -> Lukitus). PIN tallennetaan samaan laitteen suojattuun tallennustilaan kuin kirjautumisistunto - ei pelkkänä tekstinä.',
  },
  {
    title: 'Tietojen näkyvyys',
    body:
      'Tietokantatasolla on pakotettu, ettei kukaan voi lukea tai muokata toisen käyttäjän menoja, luokkia tai budjetteja - tämä ei ole pelkkä sovelluksen käyttöliittymän rajoitus. Luokan jakaminen toisen käyttäjän kanssa vaatii aina vastaanottajan hyväksynnän ennen kuin mitään näkyy hänelle.',
  },
  {
    title: 'Kuittien kuvat',
    body:
      'Päätät itse, tallennetaanko kuittikuva ollenkaan ja mihin (Asetukset -> Kuittikuvat) - vaihtoehdot ovat sovelluksen oma tallennustila, laitteen kuvagalleria tai ei tallennusta lainkaan. Kuvaa käytetään tekoälyanalyysiin (Google Gemini) vain silloin, kun itse valitset kuvata kuitin kuittiskannauksella.',
  },
  {
    title: 'Tekoälyavustaja',
    body:
      'Avustaja näkee omista tiedoistasi vain sen, minkä se itse pyytää - ja vain sinun omasi, täsmälleen samalla tietokantatason rajauksella kuin missä tahansa muuallakin sovelluksessa (jaetun luokan tapauksessa näkyvyys ulottuu tasan niin pitkälle kuin se on itsellesikin sallittua, ei pidemmälle). Avustaja ei koskaan tee muutoksia puolestasi: se voi vain ehdottaa menon lisäämistä tai budjetin asettamista, ja ehdotus tallentuu vasta kun hyväksyt sen itse - täsmälleen samaan tapaan kuin kuitin tiedot tarkistetaan ennen tallennusta. Viestisi käsittelee Anthropicin Claude-tekoälymalli; niitä ei käytetä mallin kouluttamiseen.',
  },
  {
    title: 'Tietoliikenne',
    body: 'Kaikki yhteydet Supabaseen ja muihin palveluihin kulkevat salattuna (HTTPS).',
  },
  {
    title: 'Tietojen poistaminen',
    body:
      'Voit poistaa tilisi ja kaikki tietosi pysyvästi milloin tahansa (Asetukset -> Profiili -> Poista profiili).',
  },
];

export default function SettingsSecurityInfoScreen() {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Pressable onPress={() => router.back()} style={styles.closeButton} hitSlop={Spacing.two}>
            <ThemedText type="link">Sulje</ThemedText>
          </Pressable>

          <ThemedText type="title" style={styles.title}>
            Tietoturva
          </ThemedText>

          {SECTIONS.map((section) => {
            // Lukitus-osio koskee vain natiivia (expo-local-authentication/
            // expo-secure-store eivät toimi webissä) - samaa syytä miksi
            // Lukitus-asetuskin on piilotettu webissä.
            if (section.title === 'Sovelluksen lukitus' && Platform.OS === 'web') return null;
            return (
              <ThemedView key={section.title} type="backgroundElement" style={styles.section}>
                <ThemedText type="smallBold">{section.title}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {section.body}
                </ThemedText>
              </ThemedView>
            );
          })}
        </ScrollView>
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
  },
  // Full width (not centered) so the ScrollView measures its web scrollbar
  // against the real viewport edge; alignSelf/maxWidth below centers its
  // contents within that full-width scroll area instead.
  scroll: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
  },
  closeButton: {
    alignSelf: 'flex-start',
  },
  title: {
    textAlign: 'center',
  },
  section: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
});
