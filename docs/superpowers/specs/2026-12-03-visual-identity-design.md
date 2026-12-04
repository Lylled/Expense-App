# Visual identity and rename: Menoluotsi (issue #45)

## Intent

The app still wears Expo-starter defaults (black/white theme, Expo blue `#208AEF` hardcoded across ~25 files, Expo icon and splash). Issue #45 asks for a real visual identity. During the design discussion the user also decided to rename the app.

The identity must make the app feel **trustworthy, safe and well designed, while still modern**. Target audience: roughly 28-40-year-olds who have moved from studies into working life, have more money to spend, and want to see where it goes and find places to save.

- **Positioning:** "A clear picture of your own money, without stress." A calm, knowledgeable guide, not a gamified or alarmist app and not a stiff bank.
- **Anti-goal: it must not look "AI-generated".** Concretely avoided: purple/blue gradients, glassmorphism, sparkle (✨) icons, generic cream + serif + terracotta, everything over-rounded, loud saturated colors (the user named Yazio as an example of too bright).

## Decisions made with the user

1. **Name: Menoluotsi** ("expense pilot"). Picked after a `.fi` availability check (`menoluotsi.fi` was free on 2026-12-03, `rahaluotsi.fi` was taken). The AI assistant keeps the name **Kari** (fits the theme: a pilot steers past the *karit*, reefs).
2. **Visual direction "A, Pohjoinen rauha" (Nordic calm):** deep spruce green on a slightly green-tinted off-white, sage as supporting tone, muted semantic colors, Figtree as the typeface, tabular numerals for amounts.
3. **Logo: "Ruori ja euro, iso euro".** A ship's wheel whose spokes appear only *outside* the rim as handles; a large euro sign fills the whole inside of the rim. Light mark on spruce green for the app icon.
4. **Rename goes all the way, including technical identifiers:** URL scheme `kuittisovellus` → `menoluotsi`, Android package `com.anonymous.kuittisovellus` → `fi.menoluotsi.app`. Accepted consequence: Android treats it as a new app, so test devices lose their session, PIN lock and app-sandboxed receipt photos. This is cheap now (pre-release, issue #48 still open) and impossible later.

## Approaches considered (colors in code)

1. **Extend the theme tokens and remove every hardcoded color** (chosen, my recommendation; the user handed over the how). Add semantic tokens to `Colors` in `src/constants/theme.ts` and replace the ~50 hardcoded hex values. Most work, but the identity then lives in one place, the dark theme gets its own tuned values, and #44/#46 build on it.
2. Swap the hex values in place. Fast, but colors stay scattered and dark mode can't differ.
3. Adopt a theming library (Unistyles, Nativewind). Too heavy; the existing `ThemedText`/`ThemedView` + `useTheme()` pattern is enough.

## Palette (source of truth)

Light / dark. Values come from the approved mockup; the builder may nudge a value to pass WCAG AA contrast (4.5:1 for body text, 3:1 for large text and UI glyphs) and must note any such change.

| Token | Light | Dark | Use |
|---|---|---|---|
| `background` | `#F3F5F2` | `#0F1311` | screen background |
| `surface` (new) | `#FFFFFF` | `#171C19` | cards, lists, sheets (`ThemedView type="surface"` also draws a `border` hairline) |
| `backgroundElement` | `#E3E9E4` | `#232A26` | pills, chips, tracks, quiet fills |
| `backgroundSelected` | `#D5DFD8` | `#2D3530` | selected pill/row |
| `border` (new) | `#D3DBD5` | `#2C342F` | hairlines, card borders |
| `text` | `#1E2421` | `#E8ECE9` | primary text |
| `textSecondary` | `#545E57` | `#97A29B` | secondary text |
| `textTertiary` (new) | `#7A847D` | `#7E8982` | placeholders, disabled (replaces `#8A8A8E`) |
| `primary` (new) | `#1F4D3F` | `#86BFA4` | buttons, links, active states, bars |
| `onPrimary` (new) | `#FFFFFF` | `#0F1311` | text/icons on `primary` |
| `primarySoft` (new) | `#DCE7E0` | `#1E3128` | tinted fills, active tab indicator |
| `accent` (new) | `#5E8C74` | `#B9D3C4` | highlights (e.g. "Säästökohde") |
| `danger` (new) | `#A8473B` | `#D98074` | destructive actions, errors (replaces `#D64545`/`#D7342E`) |
| `onDanger` (new) | `#FFFFFF` | `#0F1311` | text on `danger` |
| `success` / `successSoft` (new) | `#2F6B4F` / `#E0EDE5` | `#8FC9A8` / `#1B2E24` | on-track states |
| `warning` / `warningSoft` (new) | `#8A6220` / `#F3EAD8` | `#D9B36E` / `#2E2617` | near-budget states |
| `inputBackground` | `#FFFFFF` | `#2D3530` | text inputs (dark: one step lighter than `backgroundElement`, so fields stand out from their form container) |

Chart palette (for `chat/chart-view.tsx`, replacing its hardcoded six colors): six muted, distinguishable hues harmonized with the palette, spruce first, then sage, amber, slate blue, clay and plum. Exact values are the builder's call, checked for contrast against both `surface` colors.

Brand constants (not themed): spruce `#1F4D3F` (icon/splash background) and mark light `#DCE7E0`. The logo is two-colour: the whole mark (rim, handles and euro) in one colour on its background - revised on 2026-12-04 from a version with a second, sage-green euro.

## Typography

- **Figtree** (Google Fonts, OFL), weights 400/500/600/700, bundled with the app via the `expo-font` config plugin so there is no system-font flash at startup. Verify the exact Expo 57 setup against https://docs.expo.dev/versions/v57.0.0/sdk/font/ before writing it, including how it works on web.
- `ThemedText` types keep their names; their font family becomes Figtree with the matching weight. Headings get slight negative tracking (about -0.01em).
- Amounts use tabular numerals (`fontVariant: ['tabular-nums']`) wherever they appear in lists, totals and summaries.
- `global.css` (an Expo-template leftover whose only live use was the monospace stack) was removed; `MonoFont` in `theme.ts` replaces it.

## Logo and app assets

- **Source:** one SVG per variant under `assets/brand/` (the mark on spruce for the icon, the mark alone for monochrome/foreground). The euro must be a real path, not `<text>`, so the file renders the same everywhere.
- **Generated PNGs** (committed), produced by a small, re-runnable script in `scripts/` (ImageMagick is available in the dev container): `icon.png`, Android adaptive icon foreground (mark within the 66/108 safe zone) + solid spruce background color + monochrome image, `splash-icon.png`, `favicon.png`.
- **Splash:** spruce background with the light mark. A dark-mode splash variant is the builder's call.
- **iOS:** iOS is not actively tested. Point `ios.icon` at the new PNG instead of the Expo `.icon` bundle, and remove the Expo/React starter images that are no longer referenced.

## Rename checklist

- `app.json`: `name` "Menoluotsi", `slug` "menoluotsi", `scheme` "menoluotsi", `android.package` "fi.menoluotsi.app", icon/splash colors and paths. `package.json` `name`.
- Code: `use-auth.tsx` password reset redirect (`menoluotsi:///reset-password`), app lock prompt ("Avaa Menoluotsi"), `settings-about.tsx`, any other visible "Kuittikamu".
- Edge functions: `send-category-invite` (deep link, email text, sender name), `chat-assistant` system prompt ("Olet Kari, Menoluotsi-sovelluksen tekoälyavustaja ...").
- Docs: `README.md`, `CLAUDE.md`, `PROGRESS.md` (also mark #45 done).

## Smaller UI changes included

- Avustaja tab icon: sparkles → a plain chat bubble, in both `app-tabs.tsx` and `app-tabs.web.tsx` per the project's two-tab-bar rule.
- Native tab bar: background/indicator/label colors from the new tokens (`primarySoft` indicator, `primary` selected label).
- `PillButtonStyle` callers get `primary`/`onPrimary` (or `danger`/`onDanger`) from tokens instead of literals.

## Non-goals

- The web build's own layout (#46) and a home/dashboard screen (#44).
- Redesigning screen layouts. This change re-skins what exists; spacing and structure stay unless a color swap makes something unreadable.
- Changing the AI assistant's name or behavior beyond the app name in its prompt.

## Manual steps for the user (after merge)

1. Supabase Dashboard → Authentication → URL Configuration: add `menoluotsi://auth-callback` and `menoluotsi:///reset-password` (keep the old ones until every device has the new build, then remove them).
2. Redeploy `send-category-invite` and `chat-assistant`.
3. Regenerate the native project and rebuild (`npx expo prebuild --clean`, then `npm run android` - a plain `npm run android` reuses an existing `android/` folder with the old package and scheme) and uninstall the old `com.anonymous.kuittisovellus` app from test devices.
4. Register `menoluotsi.fi`, and check trademarks (PRH, TMview) before release.

## Verification

- `npm run typecheck`, `npm run lint` (zero warnings), `npm test`.
- `grep` finds no hex color literals in `src/` outside `theme.ts` (and the brand constants), and no "Kuittikamu"/"kuittisovellus" anywhere except historical notes.
- Web via Playwright: screenshots of Menot, Luokat, Koosteet, Avustaja, Asetukset and login, in light and dark.
- Native-only parts (icon, splash, native tabs, fonts) need the user's device after the rebuild.

## Left to the builder

The exact mapping of each existing call site to a token, chart hue values, the euro path geometry, the commit split (suggested: tokens and refactor → palette and font → logo and assets → rename and docs), and whether to add a dark splash.
