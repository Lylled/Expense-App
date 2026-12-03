# Menoluotsi - Progress

Tracks what's done, what's left, and why things were built the way they were. See `CLAUDE.md` for architecture/conventions. Issue numbers refer to `Lylled/Expense-App`.

## Completed features

- **Auth**: email/password sign-up (with email confirmation) and sign-in, Google OAuth (PKCE), forgot/reset password with a Have I Been Pwned breach check on new passwords, session stored in device SecureStore, sign-out, full account deletion (`delete-account` edge function).
- **App lock**: optional PIN and/or biometric lock on app foreground (native only - `expo-local-authentication`/`expo-secure-store` don't work on web, so the whole feature is hidden there).
- **Expenses**: manual add/edit/delete, receipt-photo scanning (Gemini vision via `parse-receipt`, reads store/date/items/prices and suggests a category per item, learning from the user's own past category choices), recurring expenses (daily/weekly/monthly/yearly, edit "this one" vs. "this and future" occurrences), CSV export for a chosen date range, viewing a saved receipt photo.
- **Categories**: create/edit/delete categories and subcategories, duplicate-name prevention (own categories and within a shared category's subcategories alike), moving a category's expense history to another category, archiving (two modes: hide a category's entire history, or hide it only from a given date forward while past expenses still count), sharing a category with another user by email (invite -> accept flow, shared categories show the owner's name to disambiguate from an identically-named one of the viewer's own, `has_category_access()` is the actual enforcement point in RLS).
- **Budgets**: a flat amount per period (month or all-time) at the whole-household level or per category; Koosteet shows progress against whichever budget applies.
- **Koosteet (summary)**: spend by category over week/month/year/custom/all-time, biggest expenses, budget comparison; correctly excludes/includes archived-category expenses by date cutoff.
- **Settings**: display name, theme (light/dark/system), receipt-photo storage mode (none/app-sandboxed/device gallery), app lock setup, Tietoja (about) and Tietoturva (security) info pages, feedback screen (mailto the developer).
- **Visual identity and rename** (issue #45): the app is now **Menoluotsi** (formerly Kuittikamu; scheme `menoluotsi`, Android package `fi.menoluotsi.app`). "Pohjoinen rauha" palette (spruce green on a green-tinted off-white, muted semantic colors) as semantic light/dark tokens in `theme.ts`, guarded by contrast and no-color-literal tests; Figtree typeface; "Ruori ja euro" logo (ship's wheel with a euro inside) for the app icon, adaptive icon, splash and favicon. Design rationale: `docs/superpowers/specs/2026-12-03-visual-identity-design.md`.
- **Web support**: the whole app also runs via `expo start --web` / a web build, with its own tab-bar implementation (see `app-tabs.web.tsx` in `CLAUDE.md`).
- **AI assistant "Kari"** (issue #37): a chat tab backed by the `chat-assistant` edge function (Anthropic Claude, Tool Runner). Explains how to use the app; reads the user's own expenses/categories/budgets (RLS-scoped via the caller's JWT) to answer spending questions; draws bar/line/pie charts (`react-native-svg`) when useful; can propose adding an expense or setting a budget, but never writes directly - the user confirms via a card before anything is saved. Per-user daily message cap (`chat_usage` table + an atomic `increment_chat_usage` RPC) and a 24-month clamp on read-tool date ranges bound API cost; the static part of the system prompt is cache_control'd. Deployed and confirmed working end-to-end on 2026-12-03 (migration 016 run, `ANTHROPIC_API_KEY` set, function deployed, native app rebuilt).

## Unfinished / open

- **Issue #56** - inviting someone to a shared category by email doesn't create an account for them if they don't already have one; they currently have to register separately first, then the invite resolves.
- **Issue #48** - final pre-release testing pass hasn't been done.
- **Issue #46** - the web build still looks like the native app (floating pill tab bar etc.); it's an open question whether it should look more like an ordinary website instead.
- **Issue #44** - no dedicated home/dashboard screen; Menot (the expense list) is the landing tab today.
- **Menoluotsi rename needs manual steps after merge**: in Supabase Dashboard -> Authentication -> URL Configuration add `menoluotsi://auth-callback` and `menoluotsi:///reset-password` (keep the old `kuittisovellus://` ones until every device runs the new build); redeploy `send-category-invite` and `chat-assistant`; rebuild the native app and uninstall the old `com.anonymous.kuittisovellus` app from test devices; register `menoluotsi.fi` and check trademarks (PRH, TMview) before release. Category invites emailed before the rename still link to `kuittisovellus://` and won't open the new app.
- Card containers still use `backgroundElement`; the new `surface` token (white cards) is available but not yet applied screen by screen - screens behind login weren't visually verifiable when the palette landed.
- No component/integration tests exist, only unit tests for pure logic in `src/lib/*`. UI changes are currently verified manually (Playwright on web, or a real device/emulator for native-only behavior).

## Known bugs

None currently tracked as open beyond what's listed above. Two real bugs were caught and fixed during this project (kept here since the *pattern*, not just the fix, is worth remembering - see "Design decisions" below): a false-positive archived-category check caused by Postgrest's column-omission behavior, and a recurring-expense upsert that 400'd because of a partial-unique-index/`ON CONFLICT` mismatch.

## Important design decisions (and why)

- **RLS is the real security boundary, not the app.** Every feature, including the AI assistant, is built so that a client-side bug can show a user wrong *information* at worst, never let them reach another user's *data* - access control lives in Postgres policies and `has_category_access()`, not in query filters the client happens to apply.
- **The AI assistant proposes, it never writes.** `propose_add_expense`/`propose_set_budget` validate and echo their input; the actual database write happens only when the user taps "Vahvista", through the same helpers (`addExpense`, `setBudget`) every other screen uses. This was the explicit design principle from issue #37 and is treated as a hard rule, not a suggestion - a confused or adversarial model response can at worst show a wrong suggestion, never execute anything.
- **`chat-assistant` builds its Supabase client with the caller's own JWT, not the service-role key.** This means every read tool is automatically scoped exactly like the rest of the app (a shared category is visible exactly as far as it already is elsewhere) with zero new access-control code. `send-category-invite` is the one function that legitimately needs the service-role key (it looks up another user's info to send them an invite) - that's a narrow, justified exception, not the pattern to copy by default.
- **Category names can collide on purpose, and are disambiguated by owner name, not forbidden.** A user's own "Koti" and a category shared *to* them that's also named "Koti" are allowed to coexist; `categoryDisplayName` appends "(ownerName)" only for a category that isn't the viewer's own, rather than banning the duplicate name outright, which would be more surprising for the person whose category it actually is.
- **Archiving has two modes** (hide a category's whole history vs. hide it only from a chosen date forward) because a single "archived = gone" flag wasn't enough once real usage showed people wanted to stop using a category going forward *without* losing the Koosteet history that had already counted it.
- **The static system prompt is cached, the date isn't.** Anthropic's cache_control applies to a prefix; today's date has to live in a second system block appended *after* the cached one, or putting it inside the cached block would mean the prompt is wrong (yesterday's date) on every cache hit after midnight.
- **Edge functions deliberately don't share a common module.** Each one is pasted whole into the Supabase Dashboard; a shared `lib.ts` imported across functions would break that deploy path, so some boilerplate duplication (CORS headers, `jsonResponse`) across `parse-receipt`/`chat-assistant`/`send-category-invite`/`delete-account` is accepted on purpose rather than refactored away.

## Things not to do

- Don't add a new tab, or rename/relabel one, in only `app-tabs.tsx` - `app-tabs.web.tsx` is a second, independent implementation and must be updated too, or the tab silently won't exist on web.
- Don't use `=== null` / `!== null` to check a column that might not exist yet on the live table - Postgrest omits missing columns (`undefined`) rather than nulling them; use a falsy check.
- Don't give `chat-assistant` (or any future AI-backed edge function) a tool that writes to the database directly. If a feature needs to change data, it goes through the propose-then-confirm pattern, full stop.
- Don't use the service-role key in an edge function unless there's a specific, documented reason it can't run as the caller (as `send-category-invite` does) - default to forwarding the caller's own JWT.
- Don't assume a partial unique index works as a `.upsert({ onConflict: '...' })` target without checking its `WHERE` clause matches exactly - it silently 400s otherwise (see migration 015's fix and `CLAUDE.md`).
- Don't extract a shared module for the edge functions in `supabase/functions/*` - each stays a single self-contained file, by convention, for the Dashboard-paste deploy path.
- Don't run `npm run reset-project` - it wipes the app back to the blank Expo starter template.
