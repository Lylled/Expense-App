import { Platform } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { SettingsPage, settingsStyles } from '@/components/settings-page';

const IS_WEB = Platform.OS === 'web';

type InfoSection = {
  title: string;
  body: string;
  // The app lock exists only in the phone app.
  nativeOnly?: boolean;
};

// Every statement here must stay true of the code - check it against
// the implementation (and the RLS tests) whenever a feature changes. The
// Gemini no-training statement rests on the Gemini API terms for a
// developer account in the EEA (the paid-tier data terms apply to every
// tier there); revisit it if the account or those terms change.
const SECTIONS: InfoSection[] = [
  {
    title: 'Tietoturva osana kehitystä',
    body:
      'Sovelluksen koodi on käyty läpi tietoturvan näkökulmasta, ei vain sen kannalta, että ominaisuudet toimivat. Se, ettei kukaan pääse käsiksi toisen käyttäjän tietoihin, on rajattu tietokannan tasolla eikä pelkästään sovelluksen näytöillä, ja näitä rajauksia testataan automaattisesti.',
  },
  {
    title: 'Salasanat',
    body:
      'Salasanassa on oltava vähintään 8 merkkiä. Uusi salasana tarkistetaan tunnettuja tietovuotoja vastaan (Have I Been Pwned): palveluun lähetetään vain salasanan tiivisteen (hash) viisi ensimmäistä merkkiä, ei itse salasanaa. Salasanan vaihtaminen ja tilin poistaminen vaativat nykyisen salasanan (Google-tunnuksilla tilin poisto vahvistetaan kirjoittamalla POISTA).',
  },
  {
    title: 'Kirjautuminen',
    body: IS_WEB
      ? 'Kirjautumisen ja tilit hoitaa Supabase Auth. Salasanat eivät tallennu sovellukseen itseensä. Selaimessa kirjautumisistunto säilyy selaimen omassa tallennustilassa, joten kirjaudu ulos, jos käytät yhteistä tietokonetta.'
      : 'Kirjautumisen ja tilit hoitaa Supabase Auth. Salasanat eivät tallennu sovellukseen itseensä, ja kirjautumisistunto tallennetaan laitteen omaan suojattuun tallennustilaan (Android Keystore / iOS Keychain), ei selväkielisenä.',
  },
  {
    title: 'Sovelluksen lukitus',
    body:
      'Voit halutessasi lukita sovelluksen PIN-koodilla tai biometrisellä tunnistuksella (Asetukset -> Lukitus). PIN-koodista tallennetaan vain suolattu tiiviste laitteen suojattuun tallennustilaan, ei itse koodia. Liian helppoja koodeja, kuten 0000 tai 1234, ei hyväksytä, ja muutaman väärän yrityksen jälkeen sovellus pyytää odottamaan yhä pidempään ennen seuraavaa yritystä. Lukitus poistuu, kun kirjaudut ulos.',
    nativeOnly: true,
  },
  {
    title: 'Tietojen näkyvyys',
    body:
      'Tietokannan tasolla on rajattu, ettei kukaan voi lukea tai muokata toisen käyttäjän menoja, luokkia tai budjetteja - tämä ei ole pelkkä sovelluksen käyttöliittymän rajoitus. Kun jaat luokan, vastaanottaja näkee ennen hyväksyntäänsä vain luokan nimen ja sinun nimesi; luokan menot näkyvät hänelle vasta, kun hän hyväksyy kutsun. Jaetussa luokassa kumpikin voi muokata ja poistaa vain itse lisäämiään menoja. Profiiliisi asettamasi nimi näkyy muille sovelluksen käyttäjille, jotta jaetuissa luokissa näkee, kuka mitäkin on lisännyt.',
  },
  {
    title: 'Kuittien kuvat',
    body: IS_WEB
      ? 'Selaimessa kuittikuvaa ei tallenneta mihinkään. Kun luet kuitin, kuva sekä aiempien menojesi kuvaukset ja luokat lähetetään Googlen Gemini-tekoälypalveluun, joka tunnistaa kuitin rivit ja ehdottaa niille luokat. Google ei käytä kuvia eikä menotietojasi tuotteidensa tai tekoälymalliensa kehittämiseen. Muulloin kuvia ei lähetetä mihinkään.'
      : 'Päätät itse, tallennetaanko kuittikuva ollenkaan ja mihin (Asetukset -> Kuittikuvat) - vaihtoehdot ovat sovelluksen oma tallennustila, laitteen kuvagalleria tai ei tallennusta lainkaan. Kuva tallentuu vasta, kun tallennat kuitin menot, ja vain tähän laitteeseen. Kun luet kuitin kuittiskannauksella, kuva sekä aiempien menojesi kuvaukset ja luokat lähetetään Googlen Gemini-tekoälypalveluun, joka tunnistaa kuitin rivit ja ehdottaa niille luokat. Google ei käytä kuvia eikä menotietojasi tuotteidensa tai tekoälymalliensa kehittämiseen. Muulloin kuvia ei lähetetä mihinkään.',
  },
  {
    title: 'Tekoälyavustaja',
    body:
      'Avustaja voi hakea vain sinun omia menojasi, luokkiasi ja budjettejasi, samalla tietokantatason rajauksella kuin missä tahansa muuallakin sovelluksessa (jaetusta luokasta täsmälleen sen, minkä itsekin näet). Viestisi ja avustajan hakemat tiedot lähetetään Anthropicin Claude-tekoälymallille käsiteltäviksi; niitä ei käytetä mallin kouluttamiseen. Keskusteluja ei tallenneta palvelimelle. Avustaja ei koskaan tee muutoksia puolestasi: se voi vain ehdottaa menon lisäämistä tai budjetin asettamista, ja ehdotus tallentuu vasta, kun hyväksyt sen itse.',
  },
  {
    title: 'Tietoliikenne',
    body: 'Kaikki yhteydet Supabaseen ja muihin palveluihin kulkevat salattuina (HTTPS).',
  },
  {
    title: 'Tietojen poistaminen',
    body: IS_WEB
      ? 'Voit poistaa tilisi ja kaikki tietosi pysyvästi milloin tahansa (Asetukset -> Profiili -> Poista profiili). Jos olit jakanut luokkia, myös muiden niihin lisäämät menot poistuvat.'
      : 'Voit poistaa tilisi ja kaikki tietosi pysyvästi milloin tahansa (Asetukset -> Profiili -> Poista profiili). Jos olit jakanut luokkia, myös muiden niihin lisäämät menot poistuvat. Laitteeseen tai sen kuvagalleriaan tallennetut kuittikuvat eivät poistu tilin mukana - poista ne Asetukset -> Kuittikuvat -kohdasta tai galleriasta.',
  },
];

export default function SettingsSecurityInfoScreen() {
  return (
    <SettingsPage title="Tietoturva">
      {SECTIONS.map((section) => {
        if (section.nativeOnly && IS_WEB) return null;
        return (
          <ThemedView key={section.title} type="surface" style={settingsStyles.section}>
            <ThemedText type="smallBold">{section.title}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {section.body}
            </ThemedText>
          </ThemedView>
        );
      })}
    </SettingsPage>
  );
}

