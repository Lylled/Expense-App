# Home dashboard: Etusivu (issue #44)

## Intent

Today the signed-in user lands on Menot, which only lists past expenses. The owner finds that dull and wants a landing page that is **inviting** and **sums up the household's current financial situation** from everything the app knows, with the **receipt scan one tap away**. It replaces Menot as the first screen on both the native app and the web build.

The web version must look **designed as a website**, not as a stretched copy of the phone screen (same principle as issue #46).

## Goals

- One glance answers "where does our money stand right now?" for the current month.
- Capturing a receipt (and adding an expense manually) starts from the top of the page.
- Surfaces things that need action (a pending category invite, a category budget nearly or already spent) without the user having to go looking.
- Shows what is still coming this month (upcoming recurring expenses).
- Matches the Menoluotsi visual identity (`docs/superpowers/specs/2026-12-03-visual-identity-design.md`): spruce green, Figtree, tabular numbers, calm rather than alarmist.

## Non-goals

- No new database tables, migrations, RPCs or RLS changes.
- No cross-tab data cache; each screen keeps fetching its own data.
- No period picker on the home page - it is always the current calendar month. Koosteet is where other periods live.
- The Budjetit page clarity fix (below) is a **separate task**, done after this one.

## Anti-goals

- A page that looks like a stretched phone screen on web.
- Empty placeholder boxes ("Ei huomioitavaa") - a card with nothing to say is not rendered.
- Numbers that disagree with Koosteet for the same month and scope.
- Alarmist tone: warnings use the existing muted semantic colors, not red banners everywhere.

## Constraints

- Android's native bottom bar holds at most five tabs, and all five are taken today.
- Tabs are defined in three places that must stay in sync: `src/components/app-tabs.tsx`, `src/components/app-tabs.web.tsx`, `SITE_SECTIONS` in `src/lib/site-sections.ts` (see `CLAUDE.md`).
- All conventions in `CLAUDE.md` apply: Finnish UI text, colors only from theme tokens, `formatAmount`/`formatPercent`/`isoDateToFinnish`, `Button`/`IconButton`/`Icon`, `ThemedView type="surface"` for cards, zero ESLint warnings, `useWideLayout()` (>= 900 px, web only) for website layouts, `PageMaxWidth`.

## Decisions made with the owner

1. **Navigation.** Etusivu becomes the first tab at `/`. On native, **Asetukset leaves the bottom bar** and opens from a gear `IconButton` in the home page's top-right corner; the native tabs become Etusivu, Menot, Luokat, Koosteet, Assistentti. On web, Asetukset stays where it already is (right end of the site header, with its gear icon) and the header gets an "Etusivu" link first.
2. **Headline (option C).** If the user has a whole-household monthly budget (`budgets` row with `category_id = null`, `period_kind = 'month'`), the headline is **what is left of it** and how many days remain in the month, with a progress bar; below it, smaller, this month's spend and the comparison with the previous month. Without such a budget, the headline is **this month's spend and the comparison with last month up to the same day**, plus a link "Aseta kuukausibudjetti" that opens Budjetit with "Koko talous" and "Kuukausi" preselected so only the amount is left to type.
3. **Actions.** "Kuvaa kuitti" is the largest, primary button, directly under the greeting; "Lisää meno" sits next to/below it as a secondary button. On web the receipt button reads **"Lataa kuitti"** (it picks an image file there).
   - **"Kuvaa kuitti" / "Lataa kuitti" opens the existing receipt-scan page** (`/receipt-scan`), unchanged - it does not launch the camera or file picker from home (owner's choice, 2026-12-04). No new params for `receipt-scan.tsx`.
   - **"Lisää meno" navigates to Menot (`/expenses`) with the add form already open**, via a new param on the Menot screen (same mechanism as Koosteet's existing `editId`). After saving, the user stays on Menot. The form and its submit logic stay where they are; no refactor into a shared hook (owner's choice).
   - **Tapping a row in *Viimeisimmät* or *Tulossa*** navigates to Menot with `editId` set, opening that expense for editing, as Koosteet already does.
4. **Cards, in order** (narrow / native):
   1. *Huomio* - only when something needs attention: pending invites addressed to the user, and category budgets in the `warning` or `over` tone. Hidden otherwise.
   2. *Mihin rahat menivät* - the top 3-4 top-level categories this month as bars; a category with its own monthly budget shows its budget use. Link to Koosteet.
   3. *Tulossa* - recurring expenses due in the next 14 days.
   4. *Viimeisimmät* - the five newest expenses. Link to Menot.
   5. *Kysy Karilta* - a one-line field; submitting opens the Assistentti tab with the question prefilled. **Kept on trial**: the owner will drop it if it doesn't look good.
5. **Web, wide (>= 900 px).** A full-width spruce band (same brand treatment as the sign-in pages' brand panel) holding the greeting, the headline and both action buttons. Below it two columns: wider left column with *Mihin rahat menivät* and *Viimeisimmät* (as a table, like Menot's wide layout); narrower right column with *Huomio*, *Tulossa*, *Kysy Karilta*. Web below 900 px uses the single-column native order under the site header.
6. **Data (approach A).** See Approaches.

## Approaches

- **A - existing `src/lib` fetches in parallel, pure computation in a new `src/lib/home.ts` (chosen).** No migration, no RLS change, and the numbers come from the same helpers Koosteet uses (`filterArchivedExpenses`, `buildBreakdown`, `getComparison`, `findBudget`, `budgetProgressTone`), so they cannot drift apart. Cost: six or so small queries on open; the month's expenses come as light amount rows.
- **B - one Postgres RPC returning the whole dashboard.** One round trip, but needs a hand-run migration and re-implements archiving, shared-category and budget-scope rules in SQL, risking numbers that disagree with Koosteet. Rejected.
- **C - shared client cache across tabs.** Avoids refetching, but is an app-wide data-layer rewrite, far larger than this feature. Rejected.

## How the numbers are defined

Facts from the code the definitions rest on: recurring expenses are **materialized ahead** as real `expenses` rows (up to 24 months, `GENERATION_HORIZON_MONTHS`) with future `expense_date`s and a `recurring_expense_id`; Koosteet's budget card compares the budget with the period's **total including those future rows**, while its "vs. previous period" uses only the days up to today (`getComparison`'s partial range).

- **Month** = `getPeriodRange('month', today)`.
- **Visible expenses** = the month's expenses after `filterArchivedExpenses` (same as Koosteet); includes shared categories the user can see.
- **This month's spend** (headline without a budget; the smaller line under the budget headline) = the month's whole visible total **including scheduled recurring rows** - the same number as Koosteet's "Yhteensä" for this month. *(Builder-check call: one month total everywhere on the page, so it never disagrees with Koosteet or with the category bars.)* The headline card carries one short caption that scheduled recurring expenses are included.
- **Comparable part** = visible expenses with `expense_date <= today`, used only for the comparison.
- **Comparison** = `getComparison('month', range, today)`: the comparable part vs. the previous month's same days, exactly as Koosteet computes it; shown as `formatPercent` with "enemmän/vähemmän kuin <prev month name>". Omitted when the previous month's comparable total is 0.
- **Budget left** (headline with budget) = budget amount − this month's spend (above), matching Koosteet's budget card. Negative → "Ylitetty X €" in the `over` tone. Progress bar tone from `budgetProgressTone`.
- **Days left** = days from today to month end, inclusive of today.
- **Category budget warnings** (Huomio) = every category with a `month` budget whose share of the month's total (incl. scheduled rows, same as Koosteet scoped to that category) gives `budgetProgressTone` of `warning` (>= 90 %) or `over`. Uses the existing 90 % threshold (the 80 % mentioned in the discussion was a misstatement; consistency with Koosteet wins).
- **Top categories** = `buildBreakdown(grouped, visibleExpenses, null)` (top-level rollup, same month total as the headline), top 4 by amount.
- **Upcoming** = visible expenses with `recurring_expense_id` set and `today < expense_date <= today + 14 days`, ascending by date. May cross into next month (fetch range covers it).
- **Recent** = `fetchExpensePage(0, 5)`, the same ordering as Menot (so a just-scanned receipt appears).
- **Pending invites** = `invitesAddressedTo(fetchMyPendingInvites(), session email)`, with inviter names via `fetchDisplayNames`, as in `use-category-sharing.ts`. Responding happens on Luokat; the Huomio row links there.

## Routing changes

- `src/app/(tabs)/index.tsx` becomes the home page; the current Menot screen moves to `src/app/(tabs)/expenses.tsx` (`/expenses`).
- `src/app/(tabs)/settings.tsx` moves out of the tabs to a root-level route (`src/app/settings.tsx`), registered in the root stack like the other `settings-*` pages (modal sheet with "Sulje" on native, page under the header on web). Web URL stays `/settings`.
- Update all three tab lists, `SECTION_OF_PAGE` (`/receipt-scan` and the expense pages now belong to `expenses`; `/settings` stays its own header section), and `site-sections.test.ts`.
- Anything that today navigates to `/` meaning Menot (e.g. after saving a scanned receipt) is re-checked: it should go to wherever makes sense for the flow (receipt scan opened from home returns to home).
- Assistentti accepts a `q` search param that prefills its input (not auto-sent - the user still presses send, keeping the user in control of each paid message).
- Budjetit already accepts `categoryId` and `periodKind` params; the home link passes the household value and `month`.
- Koosteet's "edit expense" link (`router.push({ pathname: '/', params: { editId } })`) must point to `/expenses`.

## Greeting

"Hyvää huomenta / päivää / iltapäivää / iltaa, <display name>" by local hour; without a display name just the greeting.

## Loading and errors

- Each card renders from its own slice of the fetched data; the headline shows a skeleton-free "–" placeholder while loading rather than 0 €.
- A failed fetch shows one inline error line at the top (existing pattern), and the cards that don't depend on it still render.
- Data reloads on focus (`useFocusEffect`), like the other tabs, so returning from the receipt scan shows the new expense.
- Empty states: a brand-new user with no expenses sees the headline at 0 € with the "Aseta kuukausibudjetti" link, no top-categories/recent cards, and a short line inviting them to scan their first receipt.

## Tests

- `src/lib/home.test.ts` covers every definition above: archived categories, future recurring rows included in the month total but excluded from the comparable part, comparison omitted at 0, warning threshold, upcoming window edges (today excluded, day 14 included, month boundary), top-4 cut.
- `site-sections.test.ts` updated for the new section set.
- `home.test.ts` also asserts that the headline total and the sum of all breakdown rows agree.
- Manual verification with Playwright on web (wide and narrow) and a check list for native (gear opens Asetukset, five tabs).

## Left to the builder

- Component split under `src/components/home/` and exact spacing, as long as it follows the tokens.
- Icon choices (from `Icon`'s set), copy details within the decisions above.
- Whether the comparison text reads "vähemmän kuin marraskuussa" or "−12 % marraskuuhun"; keep it short and Finnish.

## Separate follow-up task: Budjetit clarity

"Koko talous" is today hidden as the first row inside the category picker on Budjetit. Make it its own clearly labeled choice above the category picker. Separate change, after this one.
