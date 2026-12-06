# Menoluotsi

Suomenkielinen kulutusseurantasovellus Androidille ja selaimeen. Käyttäjä kirjaa menonsa käsin tai kuvaa kuitin, jolloin tekoäly lukee kuitista kaupan, päivämäärän ja tuoterivit ja ehdottaa jokaiselle riville luokkaa käyttäjän aiempien valintojen perusteella. Kulutusta voi seurata luokittain, budjetoida ja kysyä tekoälyavustaja Karilta.

Sovellus tunnettiin aiemmin nimellä Kuittikamu (nimenvaihto issuessa #45).

## Ominaisuudet

- **Etusivu**: kuukauden tilanne yhdellä silmäyksellä (budjetista jäljellä tai kuukauden kulutus, vertailu edellisen kuukauden samoihin päiviin), pikapainikkeet kuitin kuvaamiseen ja menon lisäämiseen, huomioitavat asiat (luokkabudjetti yli 90 % käytetty, avoimet jakokutsut), kuukauden suurimmat luokat, seuraavan 14 päivän toistuvat menot, uusimmat menot ja kysymyskenttä Karille.
- **Menot**: lisäys, muokkaus ja poisto; lista latautuu 50 menon erissä vieritettäessä ja päivittyy alas vetämällä. Toistuvat menot (päivittäin, viikoittain, kuukausittain, vuosittain), joiden muokkaus koskee joko yhtä kertaa tai tätä ja tulevia.
- **Kuitin kuvaaminen**: kuva kamerasta tai galleriasta lähetetään Edge Functionin kautta Googlen Gemini-mallille, joka palauttaa kaupan, päivämäärän ja tuoterivit hintoineen. Jokaisen rivin nimen, hinnan ja luokan voi tarkistaa ja korjata ennen tallennusta, ja jokainen rivi tallentuu menoksi omaan luokkaansa.
- **Luokat**: kaksitasoiset luokat (pääluokka → alaluokka, esim. `KOTI` → Ruoka), uudelle käyttäjälle valmiit esimerkkiluokat. Menohistorian siirto luokasta toiseen, arkistointi kahdella tavalla (koko historia piiloon, tai piiloon vain tietystä päivästä alkaen) ja luokan jakaminen toiselle käyttäjälle sähköpostikutsulla.
- **Koosteet**: kulutus viikolta, kuukaudelta, vuodelta, mukautetulta jaksolta tai koko ajalta, vertailu edelliseen jaksoon, luokkaerittely johon voi porautua, suurimmat menot, budjettivertailu ja CSV-vienti valitulta aikaväliltä.
- **Budjetit**: kuukausittainen tai koko ajan kattava kertasumma (esim. remontille) koko taloudelle tai yksittäiselle luokalle.
- **Assistentti Kari**: tekoälyavustaja (Anthropic Claude), joka neuvoo sovelluksen käytössä, vastaa kysymyksiin käyttäjän omasta kulutuksesta, piirtää tarvittaessa pylväs-, viiva- tai piirakkakaavion ja voi *ehdottaa* menon lisäämistä tai budjetin asettamista. Kari ei koskaan kirjoita tietokantaan itse: muutos tallentuu vasta, kun käyttäjä vahvistaa sen.
- **Tili ja kirjautuminen**: rekisteröityminen sähköpostivahvistuksella, kirjautuminen sähköpostilla tai Googlella, salasanan palautus, salasanan vaihto, vuotaneiden salasanojen tarkistus (Have I Been Pwned) ja tilin pysyvä poisto kaikkine tietoineen.
- **Asetukset**: profiili (näyttönimi), teema (vaalea, tumma tai järjestelmän mukaan), kuittikuvien tallennus (ei tallenneta, sovelluksen muisti tai laitteen muisti) ja säilytysaika, sovelluslukko PIN-koodilla ja/tai biometrialla (vain Android), palaute sekä Tietoja- ja Tietoturva-sivut. Natiivisovelluksessa Asetukset avautuu Etusivun ratasta painamalla, webissä sivun yläpalkista.
- **Web-versio**: sama sovellus toimii selaimessa verkkosivuston tapaisella ulkoasulla: yläpalkin tekstinavigaatio, leveällä näytöllä Menot taulukkona, Luokat ja Koosteet kahdessa sarakkeessa sekä kirjautumissivut jaettuina brändipaneelin kanssa.
- **Saavutettavuus**: nimetyt kentät, ruudunlukijalle ilmoitettavat virhe- ja tilaviestit, 44 pt:n kosketusalueet, WCAG AA -kontrastit (testattu) ja webissä maamerkit ja sivuotsikot.

## Tekninen toteutus

- **Sovellus**: Expo SDK 57, React Native 0.86, React 19, TypeScript (strict). Reititys `expo-router`illa (`src/app`); välilehdet on toteutettu erikseen natiiviin (`src/components/app-tabs.tsx`) ja webiin (`src/components/app-tabs.web.tsx` + `site-header.web.tsx`). React Compiler on käytössä.
- **Taustapalvelu**: [Supabase](https://supabase.com), ei omaa palvelinta. PostgreSQL-tietokanta, autentikointi (sähköposti/salasana ja Google OAuth, PKCE) ja Edge Functions. **Row Level Security on varsinainen pääsynhallinta**: jokaisella taululla on RLS-säännöt, ja jaettujen luokkien oikeudet tarkistaa tietokannan `has_category_access()`-funktio.
- **Edge Functions** (`supabase/functions/`, Deno): jokainen on yksi itsenäinen tiedosto, joka voidaan liittää suoraan Supabasen dashboardiin.
  - `parse-receipt`: kuitin luku Gemini-näkömallilla, käyttäjäkohtainen päiväraja.
  - `chat-assistant`: Kari (Anthropic Claude). Käyttää kutsujan omaa istuntoa, joten RLS rajaa sen näkemät tiedot samoin kuin sovelluksessa. Käyttäjäkohtainen päiväraja viesteille.
  - `send-category-invite`: luokan jakokutsun sähköposti (Resend). Ainoa funktio, joka perustellusta syystä käyttää service role -avainta; rajoitettu 20 sähköpostiin käyttäjää kohden päivässä.
  - `delete-account`: käyttäjän tilin ja kaikkien tietojen poisto.
- **API-avaimet** (Gemini, Anthropic, Resend) ovat vain Edge Functionien salaisuuksina eivätkä koskaan päädy sovellukseen.
- **Kuittikuvia ei ladata pilveen**: ne joko jätetään tallentamatta tai tallennetaan laitteelle.
- **Tietokantamuutokset** ovat numeroituja SQL-tiedostoja (`supabase/sql/001`–`021`), ja tietokannan tyypit (`src/lib/database.types.ts`) ylläpidetään käsin samassa muodossa kuin Supabasen generoimat.

### Hakemistorakenne

```
src/app/          näkymät ja reitit: (auth) kirjautuminen, (tabs) viisi välilehteä, muut modaaleina/sivuina
src/components/   käyttöliittymäkomponentit
src/lib/          sovelluslogiikka ja kaikki Supabase-kutsut, yksikkötestit (*.test.ts)
src/hooks/        istunto (use-auth), teema ym.
src/constants/    teeman värit, välistykset ja fontit (theme.ts)
supabase/sql/     tietokantamigraatiot numerojärjestyksessä
supabase/functions/  Edge Functions
supabase/tests/   RLS-testit
scripts/          testidatan generointi, RLS-testien ajo, brändikuvien generointi
docs/             suunnitteludokumentit ja brändi-intro
```

Tarkemmat arkkitehtuuri- ja koodauskäytännöt ovat tiedostossa `CLAUDE.md`, ja kehityksen tila ja suunnitteluratkaisujen perustelut tiedostossa `PROGRESS.md`.

## Kehitysympäristön pystytys

### Vaatimukset

- Node.js 20 LTS tai uudempi
- Android-kehitykseen Android Studio, Android SDK ja **JDK 17** (Android Studion mukana tuleva uudempi JDK ei toimi tämän projektin natiivibuildin kanssa). Sovellus käyttää natiivimoduuleja, joten se **ei toimi Expo Go -sovelluksessa**, vaan tarvitaan oma dev client -build.
- Supabase-projekti (ilmainen taso riittää kehitykseen)
- RLS-testeihin paikallinen PostgreSQL-palvelin (`initdb`, `pg_ctl`)

### 1. Asennus

```bash
git clone <repo-url>
```

```bash
cd Expense-App
```

```bash
npm install
```

Kopioi `.env.example` nimelle `.env.local` (ei committoida) ja täytä arvot Supabasen dashboardista (**Settings → API**):

```
EXPO_PUBLIC_SUPABASE_URL=...
EXPO_PUBLIC_SUPABASE_ANON_KEY=...
```

Käytä **Publishable/anon**-avainta, ei koskaan Secret- tai service_role-avainta.

### 2. Tietokanta

Aja `supabase/sql/`-kansion tiedostot Supabasen **SQL Editorissa** numerojärjestyksessä (001–021). Ne luovat taulut, RLS-säännöt, oletusluokkien automaattisen luonnin uusille käyttäjille sekä käyttörajoihin tarvittavat taulut ja funktiot.

### 3. Autentikointi

Supabasen dashboardissa (**Authentication**):

- **Providers → Email**: sähköpostivahvistus päälle, salasanan vähimmäispituudeksi 8 (sama kuin sovelluksessa) ja "Require current password when updating" päälle.
- **URL Configuration → Redirect URLs**: lisää `menoluotsi://**` (salasanan palautus- ja Google-kirjautumislinkit) sekä web-version osoite, esim. `http://localhost:8081/**`.
- **Providers → Google** (valinnainen): Google Cloudin OAuth-asiakkaan tunnus ja salaisuus.

### 4. Edge Functions

Luo jokainen funktio dashboardissa (**Edge Functions → Deploy a new function**, nimeksi kansion nimi, sisällöksi `index.ts`) tai Supabase CLI:llä (`supabase functions deploy <nimi>`). Salaisuudet lisätään kohdassa **Edge Functions → Secrets**. `SUPABASE_URL`, `SUPABASE_ANON_KEY` ja `SUPABASE_SERVICE_ROLE_KEY` ovat valmiina kaikille funktioille.

| Funktio | Tarvittava salaisuus | Valinnaiset asetukset |
| --- | --- | --- |
| `parse-receipt` | `GEMINI_API_KEY` ([aistudio.google.com/apikey](https://aistudio.google.com/apikey)) | `GEMINI_MODEL`, `RECEIPT_DAILY_SCAN_LIMIT` (oletus 50) |
| `chat-assistant` | `ANTHROPIC_API_KEY` ([console.anthropic.com](https://console.anthropic.com/settings/keys)) | `CLAUDE_MODEL`, `CHAT_DAILY_MESSAGE_LIMIT` (oletus 60) |
| `send-category-invite` | `RESEND_API_KEY` ([resend.com/api-keys](https://resend.com/api-keys)) | `INVITE_DAILY_EMAIL_LIMIT` (oletus 20) |
| `delete-account` | ei tarvita | – |

Jokaisen funktion tiedoston alussa on tarkempi kuvaus siitä, mitä se tekee ja mitä migraatioita se edellyttää.

### 5. Ajaminen

Android, ensimmäisellä kerralla ja aina kun natiiviriippuvuudet muuttuvat (kestää useita minuutteja):

```bash
npm run android
```

Sen jälkeen pelkät JS/TS-muutokset latautuvat nopeasti dev clientiin:

```bash
npx expo start --dev-client
```

Web-versio:

```bash
npm run web
```

### Tarkistukset ja testit

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

```bash
npm run test:rls
```

- `typecheck` ajaa TypeScriptin tyyppitarkistuksen, `lint` ESLintin (tavoitteena nolla varoitusta).
- `test` ajaa yksikkötestit (`src/lib/*.test.ts`): sovelluslogiikka, numeroiden ja päivämäärien muotoilu, CSV-vienti sekä teeman värikontrastit ja se, ettei värejä kirjoiteta koodiin suoraan.
- `test:rls` ajaa kaikki migraatiot väliaikaiseen paikalliseen PostgreSQL-kantaan ja tarkistaa eri käyttäjinä, mitä RLS-säännöt sallivat (`supabase/tests/rls.test.sql`).

Älä aja `npm run reset-project` -komentoa: se palauttaa projektin tyhjäksi Expo-pohjaksi.

### Testidata

`scripts/seed-test-data.mjs` lisää olemassa olevalle tunnukselle realistisia testimenoja usealta kuukaudelta (kuukausittaiset laskut, ostokset ja remontin kaltaisen projektin kulut), jotta koosteita ja budjetteja on mielekästä kokeilla. Ajo-ohjeet ja ympäristömuuttujat (`SEED_EMAIL`, `SEED_PASSWORD`, valinnaiset `SEED_MONTHS_BACK`, `SEED_RENOVATION_COUNT`, `SEED_RENOVATION_MONTHS`) ovat tiedoston alussa.

## Tiedossa olevat rajoitukset

- **Kuitin lukeminen vaatii verkkoyhteyden**, ja tekoäly voi lukea hyvin huonolaatuisen tai rypistyneen kuitin väärin. Siksi jokainen rivi tarkistetaan ennen tallennusta.
- **Laitteen muistiin tallennettua kuittikuvaa ei voi avata sovelluksesta jälkikäteen**, koska galleriakuvaan ei jää pysyvää viitettä. "Sovelluksen muisti" -valinnalla kuva linkittyy menoon ja aukeaa menolistasta.
- **Sovelluslukko on vain Android-sovelluksessa**; web-versiossa se on piilotettu, koska tarvittavat moduulit eivät toimi selaimessa.
- **Web-versiota ei ole julkaistu**, vaan se on toistaiseksi demokäytössä. Siksi salasanan palautuslinkki avaa aina sovelluksen (`menoluotsi://`), ja palautukseen tarvitaan puhelimeen asennettu sovellus.
- **Luokan jakokutsujen sähköpostit menevät toistaiseksi vain Resend-tilin omistajalle**: lähettäjänä on Resendin testiosoite, kunnes sovellukselle rekisteröidään oma verkkotunnus. Kutsun linkit avaavat myös vain asennetun sovelluksen.
- **Vuotaneiden salasanojen tarkistus tehdään sovelluksessa**, ei Supabasen palvelimella (palvelinpuolen tarkistus vaatii Supabasen maksullisen tason).
- **Gemini API vaatii maksutilin ennen julkaisua**: EU/ETA-alueen käyttäjille tarjottavassa sovelluksessa saa käyttää vain Geminin maksullista palvelua.
- **iOS:ää ei ole testattu.**
- **Testit kattavat vain sovelluslogiikan ja RLS-säännöt**; komponentti- ja integraatiotestejä ei ole, joten käyttöliittymä tarkistetaan käsin (web Playwrightilla, natiivi laitteella tai emulaattorilla).

Avoimet kehitysideat ja bugit ovat [GitHub-issueissa](../../issues).
