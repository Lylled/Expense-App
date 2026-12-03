# Visual Identity and Menoluotsi Rename Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Re-skin the app with the approved "Pohjoinen rauha" palette, Figtree typeface and "Ruori ja euro" logo, and rename it from Kuittikamu to Menoluotsi, including scheme and Android package.

**Architecture:** All colors move into semantic tokens in `src/constants/theme.ts` (light + dark), and every call site reads them through `useTheme()`. Unit tests guard the palette's contrast and forbid color literals outside the theme. Brand assets are generated from committed SVG sources by a re-runnable script.

**Tech Stack:** Expo SDK 57, React Native 0.86, expo-router, expo-font (config plugin), Jest (`jest-expo`), ImageMagick (`convert`, available in the dev container).

**Spec:** `docs/superpowers/specs/2026-12-03-visual-identity-design.md`

## Global Constraints

- UI text Finnish; code, identifiers, comments English (CLAUDE.md).
- `npm run typecheck`, `npm run lint` (zero warnings, React Compiler rules included) and `npm test` pass after every task.
- Palette values are the spec's table, verbatim. A value may change only to pass WCAG AA (4.5:1 body text, 3:1 large text/UI glyphs); record any change in the spec's table in the same commit.
- Name "Menoluotsi", slug/scheme `menoluotsi`, Android package `fi.menoluotsi.app`. The assistant stays "Kari".
- Any tab change goes in both `src/components/app-tabs.tsx` and `src/components/app-tabs.web.tsx`.
- Check Expo 57 docs (https://docs.expo.dev/versions/v57.0.0/) before writing Expo-specific code (font plugin, splash, adaptive icon).
- Translucent black scrims (`rgba(0, 0, 0, x)`) behind modals are allowed literals; nothing else is.
- `node_modules` is not installed in a fresh container: run `npm ci` before Task 1.

## Review Focus

1. **Text on `primary` in dark mode:** dark `primary` is a light green, so any button that still hardcodes white text becomes unreadable. Covered by Task 2's literal guard (also bans `'white'`/`'black'`) and Task 1's `onPrimary` contrast test.
2. **Android custom font weights:** with a custom family, `fontWeight` alone can fall back to the system font on Android. Task 4 maps every weight to its own registered family and its guard test fails on `fontWeight` used without `fontFamily` in `themed-text.tsx`.
3. **Placeholder and secondary text contrast:** `textTertiary` on `inputBackground` and `textSecondary` on `surface`. Pinned in Task 1's contrast test.
4. **Semantic text on soft fills** (`warning` on `warningSoft`, `success` on `successSoft`, `danger` on `surface`), as used by budget chips. Pinned in Task 1.
5. **Old links after the rename:** invite emails already sent and the Supabase redirect allowlist still point at `kuittisovellus://`. Not testable here; Task 6 lists the manual steps in PROGRESS.md and the final hand-off message.

---

### Task 1: Semantic color tokens with contrast tests

**Files:**
- Create: `src/lib/color-contrast.ts`, `src/lib/color-contrast.test.ts`, `src/constants/theme.test.ts`
- Modify: `src/constants/theme.ts`

**Interfaces:**
- Produces: `contrastRatio(foreground: string, background: string): number` (hex `#RRGGBB` in, WCAG 2.x ratio out). `Colors.light`/`Colors.dark` gain keys `surface, border, textTertiary, primary, onPrimary, primarySoft, accent, danger, onDanger, success, successSoft, warning, warningSoft` with the spec's values; existing keys get the spec's values. `ChartPalette: { light: readonly string[]; dark: readonly string[] }` (6 entries each). `Brand = { spruce: '#1F4D3F', markLight: '#DCE7E0', markSecondary: '#8FB8A2' } as const`. `ThemeColor` stays the key union, so `ThemedText themeColor` accepts the new keys.

- [ ] **Step 1: Write failing tests**

`color-contrast.test.ts`: `contrastRatio('#000000', '#FFFFFF')` ≈ 21 (toBeCloseTo, 1), `contrastRatio('#FFFFFF', '#FFFFFF')` = 1, symmetric in argument order.

`theme.test.ts`, for both schemes (`describe.each(['light', 'dark'])`):
- `text` on `background` and on `surface` ≥ 4.5
- `textSecondary` on `background` and on `surface` ≥ 4.5
- `textTertiary` on `inputBackground` ≥ 3
- `onPrimary` on `primary` ≥ 4.5; `onDanger` on `danger` ≥ 4.5
- `primary` on `background` ≥ 3; `danger` on `surface` ≥ 4.5
- `success` on `successSoft` ≥ 4.5; `warning` on `warningSoft` ≥ 4.5
- every `ChartPalette[scheme]` entry on `surface` ≥ 3, and the 6 entries are unique
- `Object.keys(Colors.light)` equals `Object.keys(Colors.dark)` (sorted)

- [ ] **Step 2: Run** `npx jest src/lib/color-contrast.test.ts src/constants/theme.test.ts` — expected FAIL (module/keys missing).

- [ ] **Step 3: Implement** `contrastRatio` (sRGB relative luminance per WCAG 2.x) and the tokens. Chart palette order: spruce, sage, amber, slate blue, clay, plum; pick muted values that pass the test. Update the file's header comment (it still describes the Expo template). If a spec value fails a threshold, adjust minimally and update the spec table.

- [ ] **Step 4: Run** `npx jest src/lib/color-contrast.test.ts src/constants/theme.test.ts && npm run typecheck` — expected PASS.

- [ ] **Step 5: Commit** `git commit -m "Add semantic color tokens for the Menoluotsi palette"`

---

### Task 2: Replace every hardcoded color

**Files:**
- Create: `src/constants/no-color-literals.test.ts`
- Modify (each has literals today): `src/components/{category-search-picker,change-password-form,checkbox,alert-host.web,pin-setup-form,app-lock-screen,animated-icon,themed-text,themed-view,category-dropdown.styles}.ts(x)`, `src/components/auth/{auth-password-field,auth-divider,auth-text-field,auth-button}.tsx`, `src/components/chat/{action-confirm-card,chart-view}.tsx`, `src/app/{settings-receipts,settings-profile,category-expenses,feedback,settings-security,receipt-scan,budgets}.tsx`, `src/app/(tabs)/{summary,categories,chat,index}.tsx`

**Interfaces:**
- Consumes: Task 1's tokens and `ChartPalette`.
- Produces: `ThemedView` accepts `type="surface"` (already typed by `ThemeColor`). `ThemedText type="linkPrimary"` renders in `primary`.

- [ ] **Step 1: Write the failing guard test.** It reads every `.ts`/`.tsx` under `src/` with `fs` (skip `*.test.ts` and `src/constants/theme.ts`) and asserts no match for `/#[0-9a-fA-F]{3,8}\b/` and no `'white'|'black'|"white"|"black"` string literals. `rgba(0, 0, 0, …)` stays allowed. The failure message lists `file:line` for each hit.

- [ ] **Step 2: Run** `npx jest src/constants/no-color-literals.test.ts` — expected FAIL listing ~50 hits in the files above.

- [ ] **Step 3: Replace literals with tokens.** Mapping: `#208AEF`/`#3c87f7` → `primary`; white text on a primary button → `onPrimary`; `#D64545`/`#D7342E` → `danger` (text on it → `onDanger`); `#8A8A8E` → `textTertiary` (placeholders, chevrons, hints) or `textSecondary` where it is readable body text; `#8A8A8E33` → `border`; chart colors → `ChartPalette[colorScheme]`. Cards and list containers that sat on `backgroundElement` move to `surface` with a `border` hairline where the mockup shows one. `StyleSheet` files without hook access (`category-dropdown.styles.ts`) drop the color and the caller passes `theme.textTertiary`. Checkbox checked fill → `primary`, tick → `onPrimary`.

- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint` — expected all PASS, zero warnings.

- [ ] **Step 5: Visual check on web.** `npm run web`, then a Playwright script in the scratchpad screenshots login, Menot, Luokat, Koosteet, Avustaja, Asetukset in light and dark (set the theme via Asetukset → Teema, or `prefers-color-scheme` emulation for "Järjestelmä"). Fix anything unreadable. Screens behind login need a test account; if none is available, check login/register only and say so.

- [ ] **Step 6: Commit** `git commit -m "Use theme tokens instead of hardcoded colors"`

---

### Task 3: Tab bars

**Files:**
- Modify: `src/components/app-tabs.tsx`, `src/components/app-tabs.web.tsx`

**Interfaces:**
- Consumes: `primary`, `primarySoft`, `background`, `textSecondary`, `border` tokens.

- [ ] **Step 1: Native tabs.** `indicatorColor` → `primarySoft`; selected label color → `primary`; add unselected label color `textSecondary` if `NativeTabs` supports it in SDK 57 (check docs). Avustaja icon: `sf="bubble.left"`, `md="chat_bubble_outline"` (replaces `sparkles`/`auto_awesome`).
- [ ] **Step 2: Web tabs.** The focused `TabButton` uses `primarySoft` background with `primary` text; the unfocused one stays `backgroundElement`/`textSecondary`. Labels unchanged.
- [ ] **Step 3: Run** `npm run typecheck && npm run lint`; web screenshot of the tab bar in light and dark.
- [ ] **Step 4: Commit** `git commit -m "Restyle tab bars and replace the sparkles assistant icon"`

---

### Task 4: Figtree typeface and tabular numbers

**Files:**
- Create: `assets/fonts/Figtree-{Regular,Medium,SemiBold,Bold}.ttf`, `assets/fonts/OFL.txt`, `src/constants/fonts.test.ts`
- Modify: `app.json` (plugins), `src/constants/theme.ts` (`Fonts`), `src/components/themed-text.tsx`, `src/global.css`, `src/app/_layout.tsx`, amount-rendering components (`src/components/expense-list-item.tsx`, totals in `src/app/(tabs)/summary.tsx`, `src/app/budgets.tsx`, `src/app/category-expenses.tsx`)

**Interfaces:**
- Produces: `FontFamily = { regular: 'Figtree-Regular', medium: 'Figtree-Medium', semibold: 'Figtree-SemiBold', bold: 'Figtree-Bold' } as const` and `TabularNumbers = { fontVariant: ['tabular-nums'] } as const` in `theme.ts`.

- [ ] **Step 1: Get the fonts.** Static TTFs for weights 400/500/600/700 from the `@expo-google-fonts/figtree` npm tarball (`npm pack`, extract into the scratchpad, copy the four TTFs renamed as above, no dependency added) plus the OFL license text. Family names must match the file names.
- [ ] **Step 2: Write failing test** `fonts.test.ts`: each `FontFamily` value has a file `assets/fonts/<value>.ttf`; `app.json`'s `expo-font` plugin entry lists exactly those four paths; `themed-text.tsx` source has no `fontWeight` key (weights come from families).
- [ ] **Step 3: Run** `npx jest src/constants/fonts.test.ts` — expected FAIL.
- [ ] **Step 4: Implement.** Register the fonts with the `expo-font` config plugin per SDK 57 docs. Load the same files with `useFonts` in `src/app/_layout.tsx` (needed on web; harmless on native) and keep the splash screen up until loaded. `ThemedText` maps: default/small → `medium`, smallBold → `bold`, title/subtitle → `semibold` with `letterSpacing` about -0.01 × fontSize, link/linkPrimary → `medium`; `code` keeps `Fonts.mono`. `global.css` `--font-display` starts with `Figtree`. Apply `TabularNumbers` to amount texts in the listed files.
- [ ] **Step 5: Run** `npm test && npm run typecheck && npm run lint`; web screenshot confirms Figtree renders (compare a glyph like "g" against the system font).
- [ ] **Step 6: Commit** `git commit -m "Use Figtree and tabular numbers for amounts"`

---

### Task 5: Logo, app icon, splash and favicon

**Files:**
- Create: `assets/brand/menoluotsi-mark.svg`, `assets/brand/menoluotsi-mark-mono.svg`, `assets/brand/menoluotsi-icon.svg`, `scripts/generate-brand-assets.sh`
- Modify (generated): `assets/images/icon.png`, `assets/images/android-icon-foreground.png`, `assets/images/android-icon-monochrome.png`, `assets/images/splash-icon.png`, `assets/images/favicon.png`; `app.json`
- Delete: unreferenced starter images (`react-logo*`, `expo-logo`, `expo-badge*`, `tutorial-web`, `android-icon-background`, `assets/expo.icon/`) — `grep -rn` each name in `src/` and `app.json` first and keep any still referenced.

**Interfaces:**
- Consumes: `Brand` colors from Task 1 (values copied into the SVGs; SVGs cannot import TS).

- [ ] **Step 1: Draw `menoluotsi-mark.svg`** (viewBox `0 0 64 64`, transparent): rim circle center (32,32) r 19, stroke 5, `#DCE7E0`; 8 handles at 0°, 45°, … 315° from r 21.5 to r 28.5, stroke 4.5, round caps, `#DCE7E0`; euro in `#8FB8A2` as paths (no `<text>`): open arc center (33.5,32) r 11, stroke 4.5, gap of ±50° on the right, round caps; two horizontal bars y 29 and y 35 from x 19 to x 33, stroke 3.5. Tune the euro so it fills the rim like the approved preview "Ruori ja euro · iso euro". `-mono` = same shapes, all `#FFFFFF`. `menoluotsi-icon.svg` = 1024 square `#1F4D3F` with the mark scaled to about 70 % width, centered.
- [ ] **Step 2: Write `scripts/generate-brand-assets.sh`** (`set -euo pipefail`, run from repo root, uses `convert -background none -density …`): `icon.png` 1024×1024 from the icon SVG; `android-icon-foreground.png` 1024×1024 transparent with the mark inside the central 66/108 safe zone (mark ≈ 560 px); `android-icon-monochrome.png` same layout from the mono SVG; `splash-icon.png` 512×512 transparent mark; `favicon.png` 48×48 from the icon SVG.
- [ ] **Step 3: Run** `bash scripts/generate-brand-assets.sh && identify assets/images/{icon,android-icon-foreground,android-icon-monochrome,splash-icon,favicon}.png` — expected sizes as above. Read each PNG to eyeball it; compare the mark against the preview.
- [ ] **Step 4: `app.json`.** `android.adaptiveIcon`: `backgroundColor "#1F4D3F"`, drop `backgroundImage`; `expo-splash-screen`: `backgroundColor "#1F4D3F"`, `imageWidth` per docs (start at 120); `ios.icon` → `./assets/images/icon.png`. A dark splash variant is optional: same spruce looks right in both modes, so skip unless docs require it.
- [ ] **Step 5: Run** `npm run typecheck && npm run lint && npm test` (the starter-image deletion must not break an import).
- [ ] **Step 6: Commit** `git commit -m "Add Menoluotsi logo and generated app icons"`

---

### Task 6: Rename to Menoluotsi and update docs

**Files:**
- Modify: `app.json`, `package.json`, `package-lock.json` (root `name` fields), `src/hooks/use-auth.tsx:39`, `src/components/app-lock-gate.tsx:49`, `src/app/settings-about.tsx:28`, `supabase/functions/send-category-invite/index.ts:114-125`, `supabase/functions/chat-assistant/index.ts:127,142`, `README.md`, `CLAUDE.md`, `PROGRESS.md`
- Create: `src/constants/app-name.test.ts`

- [ ] **Step 1: Write failing test** `app-name.test.ts`: `app.json` has `name "Menoluotsi"`, `slug "menoluotsi"`, `scheme "menoluotsi"`, `android.package "fi.menoluotsi.app"`; no file under `src/` or `supabase/functions/` contains `Kuittikamu` or `kuittisovellus` (case-insensitive).
- [ ] **Step 2: Run** `npx jest src/constants/app-name.test.ts` — expected FAIL.
- [ ] **Step 3: Rename.** Reset redirect `menoluotsi:///reset-password`; lock prompt "Avaa Menoluotsi"; about page title "Menoluotsi"; invite email: deep link `menoluotsi:///categories`, text "Menoluotsi-sovelluksessa"/"avataksesi Menoluotsin", sender `Menoluotsi <onboarding@resend.dev>`; Kari prompt "Olet Kari, Menoluotsi-sovelluksen tekoälyavustaja. Menoluotsi on suomenkielinen kulutuksenseurantasovellus." and "autat vain Menoluotsin käytössä". Keep each edge function self-contained (no shared module).
- [ ] **Step 4: Docs.** README title/intro and CLAUDE.md heading/intro say Menoluotsi (CLAUDE.md: add one line under Coding conventions: colors only via `theme.ts` tokens, enforced by `no-color-literals.test.ts`). PROGRESS.md: move #45 to Completed with a one-paragraph summary; mark the Kari deploy steps done (user confirmed 2026-12-03); add the four manual steps from the spec ("Manual steps for the user") under Unfinished.
- [ ] **Step 5: Run** `npm test && npm run typecheck && npm run lint` — expected PASS.
- [ ] **Step 6: Commit** `git commit -m "Rename the app to Menoluotsi"` and push the branch.

---

### Task 7: Whole-branch verification

- [ ] **Step 1:** `npm run typecheck && npm run lint && npm test` on the final branch.
- [ ] **Step 2:** Web screenshots (Playwright, scratchpad) of every tab and the login screen in light and dark; check nothing renders in the old blue and no text is unreadable.
- [ ] **Step 3:** Report to the user: what changed, screenshots, and the manual steps (Supabase redirect URLs, redeploy both edge functions, native rebuild + uninstall old app, register menoluotsi.fi, trademark check). Native-only parts (icon, splash, native tabs, embedded fonts) are unverified until their device build.
