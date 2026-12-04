@AGENTS.md

# Menoluotsi

A Finnish-language expense-tracking app ("meno" = expense, "luotsi" = pilot; formerly "Kuittikamu", renamed in issue #45). Targets Android (native, via a custom dev client) and web; iOS is not actively tested. Supabase is the only backend - there is no separate server you write and run yourself.

## Architecture

- **Routing**: `expo-router` file-based routing under `src/app`. `(auth)` and `(tabs)` are route groups (tabs: Etusivu at `/`, Menot at `/expenses`, Luokat, Koosteet, Assistentti - Android's bottom bar holds at most five, so Asetukset is a root-stack page opened from Etusivu's gear on native and from the site header on web); `src/app/_layout.tsx` guards between them based on `useAuth()`'s session (see `src/hooks/use-auth.tsx`). Everything outside the two groups (`receipt-scan`, `budgets`, `category-expenses`, `settings`, `settings-*`, `feedback`) is a modal pushed on top of the tabs stack.
- **Tabs are defined TWICE, on purpose**: `src/components/app-tabs.tsx` uses `expo-router/unstable-native-tabs` (native Android/iOS only - this API does not meaningfully render on web), and `src/components/app-tabs.web.tsx` is a separate implementation for the web build using `expo-router/ui`'s `Tabs` for routing only (its `TabList` is hidden). The web's visible navigation is `SiteHeader` (`src/components/site-header.web.tsx`), rendered by the root layout above every signed-in page, with its sections in `SITE_SECTIONS` (`src/lib/site-sections.ts`) - a third place to update when the tab set changes. On web the pages outside the tabs open as ordinary pages under that header with a `PageBack` breadcrumb; on native they stay modal sheets with "Sulje" (issue #46). **Adding, removing or relabeling a tab means editing both files, plus `SITE_SECTIONS`** - this has already caused one real bug (a new tab working on native but silently missing on web) in this project.
- **Layers**: `src/app` (screens/routes) -> `src/components` (presentational + a few screen-specific pieces) -> `src/lib` (all business logic and every Supabase call) -> `src/hooks` (cross-cutting state: auth, theme). Screens should not call `supabase` directly for anything that already has a `src/lib` helper; add one instead of inlining a query a second time.
- **Database**: Postgres via Supabase, migrations as plain numbered `.sql` files in `supabase/sql/` (001, 002, ... - there is no Supabase CLI/project access from this environment, so migrations are written by hand and the user runs them manually in the Supabase SQL editor; tell them when a new one needs running). **Row Level Security is the actual access-control boundary**, not the app's UI - every table has RLS policies, and a shared/multi-user feature (category sharing) is enforced by a `has_category_access()` function used in policies, not by client-side filtering alone.
- **`src/lib/database.types.ts` is hand-written**, not generated (no CLI access). Keep it in sync by hand whenever a migration changes a table's shape - it's intentionally shaped exactly like real Supabase codegen output (Row/Insert/Update/Relationships per table) so it's a drop-in replacement if real codegen is ever wired up.
- **Edge Functions** (`supabase/functions/*/index.ts`, Deno): `parse-receipt` (Gemini vision, reads a receipt photo), `chat-assistant` (Anthropic Claude, the "Kari" AI assistant), `send-category-invite` (Resend, emails a category-share invite), `delete-account`. Each is a single self-contained file meant to be pasted directly into the Supabase Dashboard's edge function editor - **no shared imports between them**, by established convention; copy boilerplate (CORS headers, `jsonResponse` helper, `Deno.serve` structure) rather than extracting a shared module. Each function's own top-of-file comment documents which secret(s) it needs and the deploy command.
- Most edge functions that touch the database build their Supabase client with the **caller's own forwarded JWT** (anon key + `Authorization` header), not the service-role key, so normal RLS applies with no extra access-control code. `send-category-invite` is the one deliberate exception (needs to look up another user's data to send an invite) and uses the service-role key for that specific, narrow reason.

## Technologies

- Expo SDK 57 (see `AGENTS.md` - the API has changed from what you may remember; check https://docs.expo.dev/versions/v57.0.0/ before writing Expo-specific code), React Native 0.86, React 19, TypeScript (strict).
- `expo-router` (including `unstable-native-tabs` and `expo-router/ui`), `react-native-reanimated`, `react-native-svg` (chat assistant's charts + the Google logo asset), `expo-image`, `expo-local-authentication` + `expo-secure-store` (app lock), `expo-file-system` + `expo-media-library` (receipt photo storage).
- Supabase: Postgres + RLS, Auth (email/password + Google OAuth, PKCE flow), Storage is not used (receipt photos are either device-local or app-sandboxed, never uploaded), Edge Functions.
- Gemini (`parse-receipt`) and Anthropic Claude (`chat-assistant`) as the two external AI APIs, both called only from edge functions - API keys never reach the client.
- Jest + `jest-expo` for unit tests (`src/lib/*.test.ts` - pure logic only, no component/integration tests exist), and SQL RLS tests in `supabase/tests/` (`npm run test:rls`). ESLint (`eslint-config-expo`), React Compiler is enabled.

## Coding conventions

- **UI text is Finnish; code, identifiers and comments are English.**
- **Colors only come from the tokens in `src/constants/theme.ts`** (light + dark `Colors`, `ChartPalette`, `Brand`) - `src/constants/no-color-literals.test.ts` fails on any hex or `'white'`/`'black'` literal elsewhere in `src/`, and `theme.test.ts` keeps key text/background pairs at WCAG AA contrast. Text uses Figtree via `FontFamily` (pick weight by family, never `fontWeight`); amounts in columns use `TabularNumbers`. Cards, sections and sheets are `ThemedView type="surface"` (adds a hairline border); `backgroundElement` is for pills, chips and bar tracks. Brand assets are generated from `assets/brand/*.svg` with `node scripts/generate-brand-assets.js`.
- **Controls**: text buttons are `Button` (`primary`/`secondary`/`danger`, `compact`/`regular`, `loading`), icon-only buttons are `IconButton` (44pt touch target, `accessibilityLabel` required), and icons are `Icon` (Material Symbols / SF Symbols via `expo-symbols`) - never a text glyph or emoji standing in for an icon. Give every custom `Pressable` an `accessibilityRole`. A checkbox with visible text is `Checkbox` with `label` (not a checkbox inside another pressable).
- **Choices and menus**: `alert()` only for a confirmation of up to three buttons - Android's native Alert drops the rest. A list of actions is `showActionSheet()` (one `ActionSheetHost` in the root layout); a list row's "..." menu is `RowActionMenu`, which opens it. Never a native menu (`@expo/ui` Host) per list row: sibling Compose Hosts are unreliable to touch on Android.
- **Numbers and dates on screen are Finnish**: `formatAmount` ("25 307,19 €"), `formatPercent` ("-87,3 %") and `formatNumber` from `src/lib/number-format.ts` - thousands grouped with a (no-break) space, decimal comma, a space before "€"/"%". Dates as pp.kk.vvvv (`isoDateToFinnish`). An amount put into a text field for editing is `formatAmountInput` ("12,50"). CSV export alone keeps ISO dates and a decimal point.
- **Settings-style pages** (a back link, a title, surface sections) render `SettingsPage` and `settingsStyles.section` rather than repeating the frame.
- **Web layouts**: `useWideLayout()` (web only, >= 900px) switches pages to website layouts - Menot as a table (`ExpenseTableHeader`), Luokat as a two-column grid, Koosteet in two columns, sign-in pages split with a brand panel. The native app never takes these branches; list/report pages use `PageMaxWidth`; form and settings pages add `usePageColumn()` so they line up with the site header at `FormMaxWidth`.
- Theming goes through `ThemedText`/`ThemedView` (`src/components/themed-*.tsx`) and the tokens in `src/constants/theme.ts` (`Colors`, `Spacing`, `PillButtonStyle`/`PillButtonDisabledStyle`, `TextFieldStyle`, etc.) - don't hand-roll a color or spacing value that already has a token, and don't inline a button style that `PillButtonStyle` already covers.
- Before adding a helper, check `src/lib/categories.ts`, `src/lib/expenses.ts`, `src/lib/budgets.ts`, `src/lib/period.ts`, `src/lib/summary.ts` - small cross-screen helpers (e.g. `categoryDisplayName`, `pickableCategories`, `isExpenseVisibleForArchiving`, `formatAmount`) already exist and are meant to be reused rather than re-derived per screen.
- **Postgrest column omission is not `null`**: if a column doesn't exist yet on the live table (e.g. a migration hasn't been run), `select('*')` silently omits that key from the response (`undefined`), not `null`. Use a falsy check (`!!value`) on such fields, never a strict `=== null`/`!== null` check, or you'll get a false positive against the live database that `tsc`/tests can't catch.
- **A PARTIAL unique index cannot be an `ON CONFLICT` inference target for a simple-column-list `.upsert()`** unless the `WHERE` clause is repeated in the conflict target, which `supabase-js` can't express - this has bitten this project once already (migration 015 fixed it by dropping the `WHERE`, since Postgres never treats two NULLs as equal in a unique index anyway, so the partial index wasn't adding real protection).
- The project maintains a **zero-ESLint-warning standard** - fix a newly introduced warning rather than accepting it, including React Compiler's `react-hooks/*` rules (e.g. don't mutate a `let` declared in render scope; build a derived array with `.reduce`/`.map` instead).
- Anything that writes data on the AI assistant's behalf follows a **propose-then-confirm** pattern: a tool only validates and echoes its input back (never calls `.insert()`/`.upsert()` itself), the app renders a confirm/cancel card, and only the user's own tap performs the real write through the same `src/lib` helper (`addExpense`, `setBudget`) every other screen already uses. Don't shortcut this for a "convenience" write path - it's the actual security control, not just UX.

## Skills to use

The owner expects the relevant skills to be used, not just general knowledge - invoke them with the Skill tool at the start of the matching work, and say which ones you used when reporting back. For a large or multi-part task, first list the skills you plan to use for each part and wait for the owner's go-ahead.

- **Code review / audit**: `rampstack-skills:code-review-web` and `security-review` (or `claude-security:claude-security` for a full security scan).
- **Bug fix**: `superpowers:systematic-debugging` to find the cause, then `superpowers:test-driven-development` - a failing test before the fix.
- **New feature**: `superpowers:brainstorming` before designing it, `superpowers:writing-plans` for anything multi-step.
- **Migration, RLS policy or other Postgres work**: `supabase:supabase-postgres-best-practices` (and `supabase:supabase` for Supabase specifics) - plus a check in `supabase/tests/rls.test.sql`.
- **UI change**: `frontend-design:frontend-design`; `mobile-taste-skill:mobile-design-review` for the native app; `rampstack-skills:accessibility-audit` when a screen's controls or text change.
- **Tests**: `rampstack-skills:qa-testing` / `rampstack-skills:test-case-authoring` when planning what to cover.
- **Before calling work done**: `superpowers:verification-before-completion`; before opening a PR, `superpowers:requesting-code-review`.

### Elephant-Goldfish Model (EGM)

Google's EGM plugin reviews documents with "goldfish" reviewers - fresh subagents that never saw the conversation, so they catch assumptions the author (the "elephant") no longer notices. Its skills can only be started by the owner (`disable-model-invocation`; the Skill tool refuses them), so when one fits, **stop and suggest the exact command** for the owner to run rather than doing the work without it:

- A design doc, spec or plan was written or changed (e.g. `docs/superpowers/specs/`, `docs/superpowers/plans/`): `/egm:egm-review <path>` before implementing it.
- A larger feature that needs design decisions (a new table, a shared-data flow, anything touching RLS or an edge function's contract): `/egm:egm-brainstorm`, then `/egm:egm-draft`, then `/egm:egm-review` - instead of `superpowers:brainstorming` for that feature.
- A small fix or refactor where a second, context-free look is worth it: `/egm:egm-lite`.
- Checking whether docs (`CLAUDE.md`, `PROGRESS.md`, specs) still match the code: `/egm:egm-drift-report <folder>`.
- Not `/egm:egm-bootstrap` unless the owner asks - it writes a README contract into every directory.

Once the owner has started an EGM command, follow its instructions, including reading the other EGM skills' `SKILL.md` files it hands off to.

EGM artifact directory: docs/egm

## Build & test commands

- `npm run typecheck` - `tsc --noEmit`
- `npm run lint` - `expo lint` (must stay at zero warnings)
- `npm test` - `jest` (unit tests for `src/lib/*` only)
- `npm run test:rls` - runs every migration in `supabase/sql/` on a throwaway local Postgres (`supabase/tests/supabase-shim.sql` stands in for Supabase's auth schema and roles), then `supabase/tests/rls.test.sql`, which acts as different users and checks what RLS allows. Needs a local PostgreSQL server install. Run it after writing a migration, and add a check there for any new policy.
- `npm run web` - `expo start --web` (fastest way to manually verify a UI change; Playwright can drive it headlessly)
- `npm run android` - `expo run:android` (full native rebuild; required after adding/removing a native dependency such as `react-native-svg`, not just a JS change)
- `npm run reset-project` - do not run this; it resets the template to a blank starter app

Run `typecheck`, `lint` and `test` after any non-trivial change, before considering it done - plus `test:rls` after any change under `supabase/sql/`.
