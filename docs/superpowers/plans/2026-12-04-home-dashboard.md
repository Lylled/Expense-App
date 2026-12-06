# Home dashboard (Etusivu) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in landing page at `/` that sums up the current month and starts a receipt scan in one tap, on native and as a website-style page on web.

**Architecture:** Pure computation in `src/lib/home.ts` (unit tested), one data hook `src/hooks/use-home-data.ts` that calls existing `src/lib` fetches in parallel on focus, presentational cards in `src/components/home/`, and a screen `src/app/(tabs)/index.tsx` that lays them out in one column (native, narrow web) or as a spruce band + two columns (`useWideLayout()`).

**Tech Stack:** Expo SDK 57, expo-router, React Native, TypeScript strict, Jest (`jest-expo`).

**Spec:** `docs/superpowers/specs/2026-12-04-home-dashboard-design.md`

## Global Constraints

- UI text Finnish; identifiers and comments English.
- Colors only from `src/constants/theme.ts` (`Colors`, `Brand`); no hex/`'white'`/`'black'` literals (`no-color-literals.test.ts`).
- Amounts `formatAmount`, percentages `formatPercent`, dates `isoDateToFinnish`; amounts in columns use `TabularNumbers`.
- Controls: `Button`, `IconButton` (with `accessibilityLabel`), `Icon`; every custom `Pressable` has `accessibilityRole`.
- Cards are `ThemedView type="surface"`; tabs listed in `app-tabs.tsx`, `app-tabs.web.tsx` and `SITE_SECTIONS` alike.
- `npm run typecheck`, `npm run lint` (zero warnings), `npm test` pass after every task.

## Review Focus

- A brand-new user with no categories, expenses or budgets: page renders, headline 0,00 €, budget link, first-receipt hint, no empty cards. (Task 1 tests empty inputs; Task 4 renders `null` for empty cards.)
- Future recurring rows: in the month total, not in the comparison's current part, listed under Tulossa only if within 14 days. (Task 1 tests.)
- Budget exceeded: "Ylitetty" with `over` tone, never a negative "jäljellä". (Task 1 test.)
- An expense from a shared category added by someone else: Viimeisimmät row opens Menot, but Menot only opens the editor for the user's own expense (existing behavior; no change).
- Month boundary on the last days of the month: Tulossa reaches into next month. (Task 1 test.)

---

### Task 1: Pure dashboard logic

**Files:** Create `src/lib/home.ts`, `src/lib/home.test.ts`

**Interfaces (Produces):**
```ts
export type HomeExpense = ArchivableExpense & { recurring_expense_id: string | null };
export type MonthStatus = {
  monthTotal: number;                 // whole month incl. scheduled recurring rows (= Koosteet Yhteensä)
  comparisonPercentage: number | null;// null when previous comparable total is 0 or no comparison
  previousMonthName: string;          // e.g. 'marraskuu' (lowercase)
  daysLeft: number;                   // today..month end inclusive
  budget: { amount: number; left: number; spentPercentage: number; tone: BudgetProgressTone } | null;
};
export function homeFetchRange(todayIso: string): DateRange; // month start .. max(month end, today+14)
export function computeMonthStatus(input: { todayIso: string; visibleExpenses: HomeExpense[]; previousVisible: ArchivableExpense[]; budgets: Budget[] }): MonthStatus;
export function monthExpenses<T extends ArchivableExpense>(expenses: T[], todayIso: string): T[];
export type BudgetWarning = { categoryId: string; spentPercentage: number; tone: 'warning' | 'over' };
export function categoryBudgetWarnings(grouped: CategoryWithChildren[], monthVisible: SummaryExpense[], budgets: Budget[]): BudgetWarning[];
export function topCategories(grouped: CategoryWithChildren[], monthVisible: SummaryExpense[], limit?: number): BreakdownRow[]; // default 4
export function upcomingRecurring<T extends HomeExpense>(expenses: T[], todayIso: string, days?: number): T[]; // default 14
export function greetingFor(hour: number): string;
```

- [ ] Step 1: tests - `computeMonthStatus`: total includes a future recurring row; comparison uses only rows `<= today` vs previous; previous 0 → `null`; household month budget 1000 with 1240 → `left: -240`, tone `over`; no budget → `budget: null`; `daysLeft` on 2026-12-04 is 28. `monthExpenses` drops rows after month end. `categoryBudgetWarnings`: 89 % none, 90 % warning, 101 % over; a parent budget counts children. `topCategories` cuts to 4 and sums equal the month total for ≤4 categories. `upcomingRecurring`: today excluded, day 14 included, day 15 excluded, non-recurring excluded, crosses month end. `greetingFor(5,11,12,17,18,23)` → huomenta / päivää / iltapäivää / iltaa boundaries (5–10 huomenta, 11–13 päivää, 14–17 iltapäivää, else iltaa).
- [ ] Step 2: `npx jest src/lib/home.test.ts` fails (module missing).
- [ ] Step 3: implement with `getPeriodRange`, `getComparison`, `findBudget`, `budgetProgressTone`, `expensesInScope`, `buildBreakdown`; export `monthNameFor` usage via `period.ts` FINNISH_MONTHS (add `finnishMonthName(monthIndex)` export there).
- [ ] Step 4: tests pass. Step 5: commit.

### Task 2: Routing - Menot to `/expenses`, Asetukset out of the tabs

**Files:** Move `src/app/(tabs)/index.tsx` → `src/app/(tabs)/expenses.tsx`; move `src/app/(tabs)/settings.tsx` → `src/app/settings.tsx` (root stack, `pageOverTabs`, `showBack` on native); placeholder `src/app/(tabs)/index.tsx`; modify `app-tabs.tsx`, `app-tabs.web.tsx`, `site-sections.ts` (+ test), `src/app/_layout.tsx`, `summary.tsx` (editId → `/expenses`).

**Produces:** Menot reads `params.add === '1'` and opens the add form once (same handled-param pattern as `editId`). `SiteSectionKey` = `'index' | 'expenses' | 'categories' | 'summary' | 'chat' | 'settings'`; labels Etusivu, Menot, Luokat, Koosteet, Assistentti, Asetukset; `/receipt-scan` → `expenses` (breadcrumb "Menot", as before); `/settings` → `settings`.

- [ ] Step 1: update `site-sections.test.ts` for the new keys (`/expenses` → expenses, `/` → index, `/settings` → settings, `/receipt-scan` → expenses).
- [ ] Step 2: test fails. Step 3: implement moves and lists. Step 4: typecheck, lint, test pass. Step 5: commit.

### Task 3: Data hook

**Files:** Create `src/hooks/use-home-data.ts`.

**Consumes:** Task 1. **Produces:** `useHomeData(): { status: MonthStatus | null; warnings: (BudgetWarning & { name: string })[]; invites: { id: string; inviterName: string; categoryName: string }[]; top: BreakdownRow[]; upcoming: ExpenseWithCategory[]; recent: ExpenseWithCategory[]; displayName: string | null; isLoading: boolean; errorMessage: string; hasHouseholdBudget: boolean }`.

- [ ] Fetch on focus in parallel: `fetchCategories`, `fetchBudgets`, `fetchExpensesInRange(homeFetchRange(today))`, `fetchExpenseAmountsInRange(comparison.previous)`, `fetchExpensePage(0, 5)`, `fetchMyPendingInvites` (+ `invitesAddressedTo`, `fetchDisplayNames`), profile display name. Request-id guard like Koosteet. Categories decorated with `decorateWithOwnerNames`. Typecheck/lint, commit.

### Task 4: Native / narrow layout and cards

**Files:** Create `src/components/home/{home-actions,month-status-card,attention-card,top-categories-card,upcoming-card,recent-card,ask-kari-card}.tsx`; replace `src/app/(tabs)/index.tsx`; modify `src/app/(tabs)/chat.tsx` (read `q` param once into `inputText`).

- [ ] Each card returns `null` when it has nothing to show. Gear `IconButton` (native only) → `router.push('/settings')`. Actions: "Kuvaa kuitti" (web: "Lataa kuitti") primary → `/receipt-scan`; "Lisää meno" secondary → `/expenses?add=1`. Rows → `/expenses?editId=`. "Aseta kuukausibudjetti" → `/budgets` with `periodKind: 'month'` and the household preselected. Kari field → `/chat?q=`. Typecheck/lint/test, commit.

### Task 5: Wide web layout

**Files:** modify `src/app/(tabs)/index.tsx`, `month-status-card.tsx` (a `variant: 'band'` on `Brand.spruce` with `Brand.markLight`/`Brand.onSpruceMuted` text), `recent-card.tsx` (table rows when wide).

- [ ] ≥ 900 px: full-width band (greeting, status, actions in a row), then two columns (left 3fr: top categories, recent table; right 2fr: attention, upcoming, Kari) inside `PageMaxWidth`. Commit.

### Task 6: Verification and docs

- [ ] Playwright on `npm run web` at 1280 and 390 px wide, light and dark, signed in with the owner's test account; one Kari prefill check (not sent more than needed, max 10 messages). Update `CLAUDE.md` (tabs list, Settings route) and `PROGRESS.md` (issue #44 done). typecheck, lint, test. Commit and push.
