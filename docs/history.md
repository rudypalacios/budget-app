# Project history

What was built, in **chronological order** (oldest first), with the decisions
and verification notes from each stage, redesign phase and fix round. Moved
out of `CLAUDE.md` so that file only holds the rules that apply to new work.
Stages 1–9b predate this log; see `docs/SRS-presupuesto-app.md` §11 and git
history for them.

**Adding an entry:** when a stage, phase or fix branch is finished, append a
`##` section at the end with its date, branch, what changed, deviations from
the approved plan, and what was and wasn't verified. Then update the one-line
"Current stage" in `CLAUDE.md`.

Older entries describe the code as it was then: names, file paths and test
counts may have changed since, and some decisions were later reversed (each
reversal is recorded in a later entry).

## Contents

1. Stage 9b audit — LoginScenarios.txt (2026-07-28)
2. Stage 10 — Localization and default currency
3. Stage 11 — Multi-currency
4. Stage 12 — Archive/Trash engine
5. Stage 13 — Budget recommendations
6. fix/post-stage-13-review
7. fix/ux-polish-round-4
8. Stage 17 — Archive and Trash screens
9. Merge status before Stage 18
10. Stage 18 — first design abandoned (2026-09-08)
11. Stage 18 — Recurring groups (rebuilt design)
12. fix/recurring-groups-admin-and-rules-bug
13. fix/expenses-tab-grouping
14. Code-quality cleanup pass
15. Drag-and-drop-to-group rolled back (2026-09-20)
16. Presupuesto (Budget tab) redesign (2026-09)
17. Ajustes (Settings) redesign (2026-09)
18. Historial (History tab) redesign (2026-09-30)
19. Ingresos (Income tab) redesign (2026-10)
20. Gastos (Expenses tab) redesign (2026-10-03)
21. Panel redesign, fase 1 (2026-10-03)
22. Panel redesign, fase 2 (2026-10-04)
23. Panel redesign, fase 3 — rules first (2026-10-04)
24. Panel redesign, fase 3a — paying (2026-10-04)
25. Statement remainder — budget recommendation (2026-10-04)
26. Panel redesign, fase 3b — edit sheet (2026-10-04)
27. Panel redesign, fase 4 — Agrupar mode (2026-10-04)
28. Stage 19 — Balance adjustment (2026-10-04)
29. Budget summary card — opening balance + projection (2026-10-05)
30. Panel — compact rows + detail sheet (2026-10-05)
31. Due date instead of countdown (2026-10-05)
32. Panel row alignment (2026-10-05)
33. Title + amount alignment everywhere (2026-10-05)
34. Tech-debt pass: history split and Panel row actions (2026-12-05)

## Stage 9b audit — LoginScenarios.txt (2026-07-28)

A `LoginScenarios.txt` audit against 9b's implementation (2026-07-28)
found and fixed one native/web parity gap in `signInWithGoogle` (see
`src/lib/firebase/auth.ts`), and surfaced a real, deliberately-deferred
future stage — **Account Data Merge** — not yet numbered/scheduled, whose
full design lives in `docs/auth-scenarios.md` §2. See that file for the
complete scenario-by-scenario audit and the Facebook (9c) forward-looking
requirements it captured for later (§3).

## Stage 10 — Localization and default currency

- New `users/{uid}` settings-doc store (`src/store/create-document-store.ts`
  + `user-settings.ts`) — Settings got one real Save button persisting
  the whole form, replacing the old `useState` placeholders. **Superseded
  by the Ajustes redesign**: every control now writes the moment it
  changes and the Save button is gone (D-AJU-1, see its summary below).
- `i18next`/`react-i18next`/`expo-localization` added; `src/localization/`
  now holds real `en.json`/`es.json` covering every screen and shared
  component. Device locale is detected on first launch and overridden by
  the real persisted `UserSettings.language` once it loads.
- `defaultCurrency` now actually drives new-record creation (expenses,
  income, quick-expense, recurring definitions) instead of a hardcoded
  `'GTQ'`; changing it batch-marks every recurring expense's cached budget
  recommendation `'stale'` per `docs/data-model.md` §3 (new
  `FirestoreClient.batchUpdate`, implemented on both platforms).
- `formatCurrency` is now locale-aware for output, driven by each currency's
  own fixed convention (not the UI language — see Known Issues);
  `parseAmountInput` deliberately was not made locale-aware for input — see
  the Known Issues
  entry above for why.
- Added SRS §11 Stage 17 (Trash view & restore screen), per user feedback
  during this stage's planning — `trashRetentionDays` becoming a real
  setting surfaced that no stage yet owns the screen to actually use it.

## Stage 11 — Multi-currency

- The `currency`/`exchangeRateToDefault`/`amountInDefaultCurrency`/
  `rateSource` schema was already fully designed back in Stage 6
  (`docs/data-model.md` §8) — this stage wired real values through every
  write path that previously hardcoded them (`// no multi-currency yet —
  Stage 10` comments across `src/store/expenses.ts`, `incomes.ts`,
  `recurring-expenses.ts`, `recurring-incomes.ts`).
- **Redesigned mid-stage after initial review**: currency setup moved out
  of the transaction forms entirely into a one-time-per-currency
  configuration step — new `users/{uid}/currencies/{code}` collection
  (`docs/data-model.md` §3a, `src/store/currencies.ts`) and a "Manage
  currencies" section in Settings (`src/app/currencies/`) where a
  currency is added once (pick it, fetch/enter its rate). Transaction
  forms (`ExpenseForm`/`IncomeForm`/`RecurringExpenseForm`/
  `RecurringIncomeForm`) then only ever offer a plain pick from that
  pre-configured list via new `src/components/amount-currency-field.tsx`
  — no rate entry/fetch UI per transaction at all, and the picker doesn't
  render when nothing's been configured yet. `CurrencyRateField`
  (currency `Select` + rate `TextField` + "Fetch rate" `Button`) still
  exists but is now exclusively the Settings add/refresh-rate building
  block. Rationale: most records are entered in the default currency, so
  asking for a currency + exchange rate on every entry was disproportionate
  friction for something used rarely.
- Changing `defaultCurrency` now also batch-marks every added currency
  `status: 'stale'` (`markCurrenciesStale`, `src/store/user-settings.ts`,
  mirroring the existing `budgetRecommendation.status` side effect) — a
  stale currency drops out of every transaction-form picker until
  refreshed from its Settings entry, since its rate is relative to the
  *old* default and would silently be wrong for the new one.
- `AmountCurrencyField` lays the amount field and currency picker out
  side by side on web above a new `FormRowBreakpoint` (480px,
  `src/constants/theme.ts`), stacked into a column below it — native is
  always narrower than that, so it always renders as a column with no
  platform-split file needed. Once a non-default currency is picked, the
  picker's own label shows its configured rate (e.g. `Currency (Q 8.78)`)
  via the existing `formatCurrency` convention.
- New `src/lib/exchange-rate.ts` — live-rate fetch via
  `open.er-api.com` (free, no API key), gated behind an explicit "Fetch
  rate" button and `useNetworkStatus()` (disabled offline); manual entry
  is always the field's default state either way (FR-17).
- `src/constants/currencies.ts` expanded from 3 to 15 currencies (added
  MXN, CAD, GBP, COP, ARS, CLP, PEN, BRL, DOP, HNL, CRC, PAB), each
  `formatLocale` verified against `Intl.NumberFormat` for that country's
  real grouping/decimal convention rather than assumed.
- New `formatCurrencyWithConversion` (`src/lib/format-currency.ts`) —
  dual-currency display (e.g. `$ 1.00 (Q 7.62)`) applied to History and
  Payments dashboard rows whenever a record's own currency differs from
  the default; reuses `formatCurrency`'s existing convention for both
  halves.
- Fixed one correctness gap this stage's mixed-currency data would
  otherwise have exposed: `budget.tsx`'s category-actual total now sums
  `amountInDefaultCurrency` and displays in the real `defaultCurrency`
  instead of summing raw `amount` under a hardcoded `'GTQ'` label. The
  "budgeted" side of that screen is still `sample-data.ts` — real
  budget-vs-actual wiring stays Stage 12/13's job. (A separate reported
  miscalculation on one specific historical record was flagged but
  deliberately not investigated this stage, at the user's request — see
  Known Issues.)
- `firestore.rules` gained a new `unchanged('currency')` lock on
  `expenses`/`incomes` update (paralleling the existing
  `exchangeRateToDefault` lock) — `currency` stays mutable on
  `recurringExpenses`/`recurringIncomes`, deliberately not locked there —
  plus a plain owner-only CRUD block for the new `currencies` collection.
  **Deployed to the live Firebase project** (`lighthouse-budget-app`) via
  `firebase deploy --only firestore:rules` — this stage's rules changes
  did not exist in production before that deploy.

## Stage 12 — Archive/Trash engine

- The `lifecycleState`/`trashedFromState`/`archivedAt`/`trashedAt`/
  `purgeAt` schema and its `firestore.rules` state-machine validation
  (`isValidLifecycleTransition` etc.) were already fully designed and
  deployed back at the data-modeling stage — every `add*`/`setAt` call
  already initialized these fields. This stage wired real
  archive/trash/restore/purge functions on top of that for the first time;
  **no `firestore.rules` changes were needed**.
- New `src/lib/lifecycle-transitions.ts` — pure state-machine math
  (`archiveTransition`/`trashTransition`/`restoreTransition`), unit tested
  in isolation, shared by four new store functions each in
  `expenses.ts`/`incomes.ts`/`recurring-expenses.ts`/
  `recurring-incomes.ts` (`archiveX`/`trashX`/`restoreX`/`purgeX`).
  `trashX` reads `trashRetentionDays` from `useUserSettingsStore` to
  compute `purgeAt`, mirroring the existing synchronous cross-store-read
  pattern in `user-settings.ts`'s `markBudgetRecommendationsStale`.
- **Scope decision, confirmed with the user during planning**: only
  Archive and Delete(→Trash) got UI this stage, added to every existing
  `OverflowMenu` (`expenses.tsx`/`income.tsx`'s recurring-definition and
  one-time rows, plus the Payments Dashboard's per-instance rows in
  `(tabs)/index.tsx`). Restore/Purge are engine + tests only — no UI —
  since SRS Stage 17 is explicitly where the cross-type browse/restore/
  purge screen lands. See Known Issues.
- **Fixed a real, previously-silent gap this stage's testing surfaced**:
  `createCollectionStore`'s `subscribe()` has no server-side query filter,
  so every store's `items` already contained every document ever created,
  unfiltered — before this stage, only `categories/index.tsx` and the two
  screens' recurring-definition sections filtered by `lifecycleState` at
  all. Archiving/trashing a record would have flipped its Firestore field
  with zero visible effect. Added `lifecycleState === 'active'` filtering
  to `expenses.tsx`/`income.tsx`'s one-time sections, `budget.tsx`'s
  category-actual total, and — centrally — `buildPaymentRows`
  (`src/lib/payments-dashboard.ts`), which both the Payments Dashboard and
  History already share, so both are covered by the one change.
- New minimal toast primitive (`src/store/toast.ts` +
  `src/components/ui/toast.tsx`, mounted once in `_layout.tsx`) gives
  Archive/Delete a visible confirmation ("moved to Archive"/"moved to
  Trash") now that a row simply disappearing from its list would otherwise
  be the only feedback. Deliberately a small custom store, not a toast
  library — see the user's explicit reasoning in this stage's planning
  session for why a dependency wasn't worth it here specifically.
- Extracted `toTimestamp` (previously duplicated across all four
  `expenses.ts`/`incomes.ts`/`recurring-expenses.ts`/
  `recurring-incomes.ts`) to `src/lib/timestamp.ts`; `expenses.ts`/
  `incomes.ts` re-export it unchanged so existing external imports
  (`expenses/[id]/edit.tsx`, `income/[id]/edit.tsx`) didn't need to change.
- **Firestore TTL policy on `purgeAt` intentionally not enabled yet** —
  see Known Issues. This is the one piece of this stage's originally
  planned scope not executed, pending the user's explicit go-ahead on a
  live production Console change.

## Stage 13 — Budget recommendations

- Two-part scope, confirmed with the user during planning: **Part A**
  (FR-6a-6d, the stage's literal title) — per-recurring-expense 6-month
  rolling average + accept/dismiss budget recommendations. **Part B**
  (general FR-6, folded in at the user's request after reviewing the
  plan) — real per-category budgeted amounts on the Budget tab, replacing
  the hardcoded `sampleBudgets` placeholder, plus a per-recurring-expense
  breakdown reachable from each category card, since the user pointed out
  a single category total can hide which specific bill actually drifted
  (e.g. "Services" masking that only the Electrical bill changed).
- **Part A**: new `src/lib/budget-recommendation.ts`
  (`computeBudgetRecommendation`, unit tested in isolation, same
  pure-function/store-wiring split as `lifecycle-transitions.ts`) plus
  three new `recurring-expenses.ts` store functions —
  `recomputeBudgetRecommendation` (queries the definition's last 6 paid
  instances per `docs/data-model.md` §9's spec), `acceptBudgetRecommendation`,
  `dismissBudgetRecommendation`. Recompute is triggered from
  `expenses.ts`'s `setExpensePaid`/`updateExpense`/`restoreExpense`
  (whenever the touched record is a recurring instance) and from
  `updateRecurringExpense` (when its own `amount` changes). A new
  `recomputeStaleBudgetRecommendations`, called on mount from both the
  Expenses and Budget tabs, resolves the bulk `status: 'stale'` write
  Stage 11 already made on `defaultCurrency` change into a real recompute
  (data-model.md §9's "re-evaluated at read time" requirement). New shared
  `src/components/budget-recommendation-badge.tsx` renders the
  accept/dismiss UI once, reused on both the Expenses tab row and the
  Budget tab's per-category breakdown (Part B) rather than duplicated.
  **Design decision**: `docs/data-model.md` §9's "lets a dismissal
  re-surface once the average drifts further" was underspecified —
  implemented as "stays dismissed unless the new average is farther from
  the budgeted amount than it was at the moment of dismissal," not simply
  "changed at all."
- **Part B**: new `Category.monthlyBudget: number | null` field
  (`src/types/firestore.ts`, `docs/data-model.md` §4) — manually set, but
  the category-edit form pre-fills it with a suggestion
  (`suggestCategoryMonthlyBudget` in `budget-recommendation.ts`: sum of
  that category's active recurring-expense amounts, converted to
  `defaultCurrency`) when unset. Deliberately not a live derivation —
  the user's stated goal was catching *total* real spend (recurring **and**
  one-time expenses combined) exceeding what they expect, which a
  recurring-only sum would undercount. `budget.tsx`'s existing
  `actualForCategory` already summed both kinds correctly and needed no
  change. New `src/components/category-budget-card.tsx` extracts each
  category card into its own component: a summary (budgeted/actual/
  over-budget) by default, with an in-place accordion (not a modal/dialog)
  revealing the per-recurring-expense breakdown on tap — the accordion
  choice deliberately avoids this codebase's documented, still-open web
  modal/dialog-overlay gap (see Known Issues) rather than building the
  missing primitive as a side effect of this stage.
- `sample-data.ts`'s `sampleBudgets`/`SampleBudgetLine` removed (nothing
  imports them anymore); `sampleMonthlyTotals` is untouched, still used by
  `history.tsx`'s FR-7 chart — a different, still-out-of-scope aggregate.
- `expenses.test.ts`/`recurring-expenses.test.ts` needed a new
  `jest.mock('@/store/session', ...)` (mirroring the existing
  `@/store/user-settings` mock already in both files) — `recomputeBudgetRecommendation`
  reads `useSessionStore`, and without the mock, loading it transitively
  pulled in the real `@react-native-firebase/app` native module, which
  Jest can't load. Also had to keep `expenses.ts`'s `restoreExpense`
  **not** `async` (chaining via `.then()` instead) despite adding an
  await-driven recompute after its write — an `async function`'s
  not-currently-trashed guard would otherwise throw as a rejected Promise
  instead of synchronously, breaking the existing
  `expect(() => restoreExpense(...)).toThrow()` test and crashing the
  Jest worker on the unhandled rejection.
- **Manually verified end-to-end against the live `lighthouse-budget-app`
  project** (`npm run web` + a scripted Playwright session, since the user
  confirmed the account had no real data yet and wanted a full DB reset
  afterward anyway — test records prefixed `ZZ_TEST*`, left in place for
  that planned reset rather than individually cleaned up). Confirmed
  working with zero console errors: creating a recurring expense shows no
  badge with no paid history; editing a generated instance's amount +
  marking it paid surfaces the recommendation chip with the correct
  rolling-average message; **Accept** updates the budgeted amount, clears
  the badge, and toasts; **Dismiss** leaves the amount untouched, clears
  the badge, and toasts; the Budget tab shows real per-category
  budgeted/actual/remaining totals (not `sampleBudgets`); the accordion
  expands to the correct per-recurring-expense breakdown with the same
  badge reused inline; the category-edit form's Monthly budget suggestion
  correctly tracks the recurring expense's current `amount` (50 before
  Accept, 150 after); the Add Category screen renders the new field
  cleanly with no regression.
- **This verification pass caught a real bug**: `recomputeBudgetRecommendation`'s
  query (`recurringExpenseId ==`, `paid ==`, `orderBy date`) had no
  matching Firestore composite index, so every call threw
  `failed-precondition` as an unhandled promise rejection — the
  recommendation engine would have silently never worked for any user.
  Fixed by adding the index to `firestore.indexes.json` (commit
  `3e3f52a`) and deploying it to the live project via
  `firebase deploy --only firestore:indexes`, run by the user after
  Claude Code's auto-mode classifier correctly blocked doing it
  autonomously (a live production-infrastructure change). Confirmed
  enabled in the Firebase console (3 indexes total) before re-verifying.

## fix/post-stage-13-review

Branch stacked on `stage-13-budget-recommendations` (not `develop` — item
7 depends on that branch's not-yet-merged `budget.tsx`/`Category.monthlyBudget`
work), per the user's explicit direction to keep this batch of fixes
separate rather than piling onto Stage 13 itself. Seven gaps found during
live review of Stage 13, spanning several already-shipped stages:

- **One-time expense/income date field relabeled** "Due date" → "Date"
  (`expenses.form.date`/`income.form.date`, `expense-form.tsx`/
  `income-form.tsx`) — a one-time entry can be past, present, or future
  (e.g. money borrowed to repay later), so "due" was misleading.
  **Bundled alongside**: `addExpense`/`addIncome` (`expenses.ts`/
  `incomes.ts`) now stamp `paidDate` from the entered `date` rather than
  `new Date()` when created already-paid — a retroactive log entry (e.g.
  "yesterday's coffee, already paid") should carry yesterday's paidDate,
  not today's. `setExpensePaid`/`setIncomeReceived` (the live toggle, on
  Dashboard and the two new tab toggles below) deliberately keep stamping
  "now" — that's a real-time action, not a backdated log.
- **"Payments" renamed "Dashboard"** (`nav.payments`, `payments.title`) —
  display-string only; internal identifiers (`payments-dashboard.ts`,
  `usePaymentsDashboard`, the `payments.*` i18n namespace itself) are
  unchanged, deliberately, to avoid pure-churn renames.
  Both native (`app-tabs.tsx`) and web (`app-tabs.web.tsx`) tab bars
  already drove off `nav.payments`, so no code changes were needed beyond
  the string values.
- **Recurring generation now includes the current month's occurrence even
  when its due day already passed** (`recurring-schedule.ts`'s
  `computeMonthlyOccurrenceDates`) — e.g. creating a due-day-1 recurring
  expense on the 2nd used to generate nothing until next month; it now
  generates immediately, showing as overdue. **This reverses a documented
  Stage 6b decision** (the removed guard, `if (occurrence >=
  normalizedStartDate)`, was explicitly locked in by a test named `'never
  generates an occurrence before startDate'`) — done per this session's
  explicit user request, not a bug that was silently patched; the test
  was renamed and its expectation flipped accordingly, with a comment
  explaining the reversal so a future reader doesn't mistake this for an
  accidental regression. Traced (not just patched) to confirm the fix is
  narrowly scoped: both affected branches (first-ever generation and the
  catch-up-from-`lastGeneratedDate` branch) only ever differed in this one
  edge case; removing the guard entirely was correct, not a partial fix.
- **Mark paid/received directly on the Expenses/Income tabs**, not just
  the Dashboard — added a `Switch` + status `Chip` to each one-time row in
  both tabs' "One-time" sections (recurring instances aren't listed
  individually on these screens, so nothing to add there). Reuses the
  exact same `setExpensePaid`/`setIncomeReceived` functions the Dashboard
  already calls — no new store logic. Since a row shown here is by
  definition still unpaid (the existing list filter already excludes paid
  ones), this is a simple always-off toggle: mark it paid, it disappears
  from the list on the next render, no new local state needed. Each
  screen's header comment was reframed from "config-only... lives
  exclusively on the Payments tab" to reflect this broadened (but still
  primarily planning-focused) scope.
- **Budget tab now relates income to expenses.** New "Income vs. Expenses"
  card (`budget.tsx`) showing money actually **received** this month
  (not expected/upcoming — confirmed with the user: this answers "do I
  literally have this much right now," not a projection) minus money
  actually **paid**, net colored green ("left to spend") or red
  ("overspent"). **Bundled alongside, confirmed with the user**: this
  also fixed a pre-existing, unrelated gap where `actualForCategory`/
  `totalActual` summed *all* paid expenses ever with no date filtering,
  despite the "this month" label — both the expense totals and the new
  income figure are now scoped to the current calendar month via
  `src/lib/cycle.ts`'s `getCurrentCycleRange()`/`isWithinCycle()` (already
  the established, tested utility for this — reused, not reinvented),
  keyed by **`paidDate`**, matching the same documented convention
  already used by `payments-dashboard.ts`'s `groupPaymentRows` ("a
  payment settled today for a 3-month-old bill belongs to *this* cycle").
  The per-recurring-expense 6-month rolling average (Stage 13) is
  deliberately left un-scoped — a separate, intentional multi-month
  calculation.
- **tsc/lint/tests**: all clean — `npx tsc --noEmit` clean, `npm run
  lint` clean, `npm test` 20/20 suites, 165/165 tests (one test renamed
  and its expectation flipped for the generation-logic reversal above; no
  new tests added for the tab-level paid/received toggles or the
  Dashboard rename, consistent with this project's testing strategy of
  deferring UI-level coverage and relying on manual verification instead).
- **Manually verified end-to-end on the live project** (same throwaway
  `ZZ_TEST*`-record approach as Stage 13, per the user's standing
  go-ahead) — confirmed all seven items working with zero console errors,
  including the paidDate-backdating fix (a coffee logged as "yesterday,
  already paid" correctly shows paidDate = yesterday on the Dashboard,
  not today) and the income-vs-expenses math (Q100 received − Q15 spent
  → "Q85.00 left to spend", correctly green).

## fix/ux-polish-round-4

Branch stacked on `fix/ux-polish-round-3` (also still unmerged), per the
same keep-each-review-round-separate convention as
`fix/post-stage-13-review`. Five items from a live-review feedback round:

- **Real theme switching, finally wired** — resolves the "`theme` ...
  stays functionally inert" Known Issue. New `useResolvedColorScheme()`
  (`src/hooks/use-theme.ts`) is now the one place that combines
  `UserSettings.theme` with the OS scheme (`'light'`/`'dark'` pass
  through directly; `'system'` falls back to the existing
  `use-color-scheme.ts`/`.web.ts` OS hooks) — both `useTheme()` (drives
  `ThemedText`/`ThemedView` and every themed component) and
  `_layout.tsx`'s `expo-router` `ThemeProvider` (drives native
  navigation chrome) now read from it, where previously each read the raw
  OS scheme independently and neither ever looked at the saved setting.
- **Recurring-instance generation now re-runs without a full app
  relaunch** — resolves the "generation only runs on app launch" Known
  Issue (reported as: new-cycle recurring items only appeared after
  fully closing and reopening the app; pulling to refresh or switching
  tabs did nothing). `_layout.tsx` now also re-runs the same catch-up
  scan (`runRecurringGeneration`) on `AppState` foreground-resume and on
  network reconnect (via `useNetworkStatus`), and `usePullToRefresh`
  (`src/hooks/use-pull-to-refresh.ts`) gained an optional `onPull`
  callback, wired to `runRecurringGeneration` on the Dashboard, Expenses,
  Income, and History tabs — so pulling to refresh is now a real action
  on those screens, not the purely cosmetic affordance it was before.
  `runRecurringGeneration`'s existing idempotency (deterministic-ID
  `setAt` writes) and in-flight guard made this safe to re-trigger
  liberally without extra de-duplication logic.
- **Fixed the underlying offline-hang bug this same generation gap was
  compounding** — resolves the "Creating a new recurring expense/income
  while offline hangs the Save button indefinitely" Known Issue.
  `expenses/new.tsx`/`income/new.tsx`'s immediate-generation-on-create
  call (`generateExpenseInstancesForDefinition`/
  `generateIncomeInstancesForDefinition`) now only runs when
  `useNetworkStatus()` reports online, since its `getDocs()` call never
  resolves offline; skipping it while offline is safe now that the
  reconnect trigger above exists to pick up the missed instance as soon
  as the device is back online, instead of requiring a full relaunch.
- **History screen now groups by month with a collapsible accordion per
  month** (`(tabs)/history.tsx`'s new `HistoryMonthGroup`) — same
  chevron-rotate accordion idiom as `category-budget-card.tsx`'s
  per-category breakdown (Stage 13), applied here per-month instead. The
  most recent month starts expanded and every older month starts
  collapsed, so the list doesn't grow into one long undifferentiated
  scroll as new months regenerate — each collapsed month is still one tap
  away, not hidden.
- **Swipe-to-navigate between tabs was raised and deliberately not built
  this round** (mobile only — web doesn't need it) — see the Known Issues
  entry above for the full finding: native tabs render the genuine OS tab
  bar controller, not a JS view, which rules out a cheap fix and makes
  this a real architecture decision (fake jump-cut swipe on top of
  `NativeTabs` vs. a pager-backed replacement that needs a new dependency).
  Worth a dedicated stage/spike.
- **tsc/lint/tests**: all clean — `npx tsc --noEmit` clean, `npm run
  lint` clean, `npm test` 23/23 suites, 176/176 tests.
  `themed-text.test.tsx` needed a new `jest.mock('@/store/user-settings',
  ...)` (same transitive-native-module idiom as the Stage 13
  `@/store/session` mocks in `expenses.test.ts`/
  `recurring-expenses.test.ts`), since `ThemedText` → `useTheme()` now
  reads `useUserSettingsStore` as a hook.
- Not yet manually verified end-to-end on a device/browser against the
  live project (unlike Stage 13/round 2/round 3) — do that before
  merging, especially the offline-hang fix and the AppState
  foreground-resume trigger, which aren't practically exercisable by
  `tsc`/`jest` alone.

## Stage 17 — Archive and Trash screens

- **Two separate destinations, not tabs/filters in one screen** — new
  `src/app/archive/index.tsx` and `src/app/trash/index.tsx`, per the
  user's explicit Gmail-style-mailboxes direction during planning (a
  single-screen-with-tabs design was proposed first and rejected). Each is
  a flat list across every applicable record type, sorted newest-first,
  with a small type-badge `Chip` per row for organization rather than
  per-type sub-screens. Both are reached from Settings' existing "Data"
  section via two new manage rows (same `Pressable`→`Card` pattern as
  Categories/Currencies), not a new tab.
- New `src/lib/lifecycle-records.ts` (pure, unit-tested) —
  `collectArchivedRecords`/`collectTrashedRecords` do the cross-collection
  filtering (no new Firestore query/index needed — every store already
  streams all lifecycle states client-side, confirmed during planning
  research), `daysUntilPurge` backs the Trash screen's "N days until
  permanent deletion" line. New `src/store/lifecycle-actions.ts` dispatches
  restore/purge by `LifecycleRecordType` to the correct per-collection
  store function — kept in `store/`, not `lib/`, since it orchestrates
  other stores rather than being pure logic.
- Restoring a trashed record can land it back in **either** `active` or
  `archived` (whatever `trashedFromState` was) — UI/toast copy says
  "Restored", never assumes "restored to active". Restoring a recurring
  definition also immediately calls `runRecurringGeneration(uid)` (a real,
  previously-unhandled gap found during planning: `restoreRecurringExpense`/
  `restoreRecurringIncome` only flipped Firestore fields and would
  otherwise wait for the next app-foreground/launch/reconnect scan to
  backfill a missed period).
- Trash rows carry a confirm `Dialog` before permanent delete (composed
  the same way `confirm-amount-modal.tsx` already does) — the one
  genuinely destructive action in this stage, unlike the existing
  no-confirm Archive/Delete-to-trash actions elsewhere. Added a real
  `danger` variant to `src/components/ui/button.tsx` for this (reused by
  both the Trash screen and the new category-delete dialog below) rather
  than duplicating an inline style override in two places.
- **Categories gain a real permanent-delete action** — raised by the user
  during plan review, not part of the SRS line as originally read. Added
  to the Categories screen itself (not the new Archive/Trash screens,
  since Categories already owns Edit and the active/archived toggle), new
  `deleteCategory` in `src/store/categories.ts`, gated on
  `canDeleteCategory` (`lifecycle-records.ts`) finding **zero** references
  to the category across all four record collections and **every**
  lifecycle state — active, archived, and trashed-but-not-yet-purged all
  count as blockers, since a trashed-but-not-purged record is still
  historical data that needs a valid `categoryId` to point to. Categories
  themselves still have no trashed state at all (unchanged) — this is a
  real hard delete, gated entirely on the dependency check rather than
  going through any archive/trash lifecycle.
- Archive screen includes categories (restore-only, no purge button —
  none exists for that type); Trash screen deliberately excludes them
  entirely (`Category.lifecycleState` can't express 'trashed'). Categories
  have no `archivedAt` field at all, so the Archive screen falls back to
  `updatedAt` for "Archived on" — documented inline in
  `lifecycle-records.ts` since it's a real, if minor, precision gap (any
  future edit to an already-archived category would also bump this date).
- **tsc/lint/tests**: all clean — `npx tsc --noEmit` clean, `npm run lint`
  clean, `npm test` 24/24 suites, 187/187 tests (11 new, all in the new
  `lifecycle-records.test.ts`).
- Deviation from the approved plan: none beyond the category-delete
  feature itself, which was added *during* plan review (not after) at the
  user's request — the plan the user approved already included it.
- **Not yet manually verified end-to-end on a device/browser** — this
  stage is UI-heavy (two new screens, a new confirm-dialog flow, a new
  category-delete path) and none of that is exercised by `tsc`/`jest`
  alone. Do that before merging: archive/restore one of each type
  (including a recurring definition, to confirm generation actually
  resumes); trash/restore/purge an expense/income/recurring definition;
  attempt to delete a category that's still referenced (including only by
  an archived or trashed-but-not-purged record) and confirm it's blocked
  with the right count, then delete one with zero references.
- Firestore TTL policy on `purgeAt` is still not enabled in production —
  unchanged by this stage (see Known Issues); this screen's manual
  "Delete permanently" works regardless.
- Committed to branch `stage-17-trash-archive` (off `develop`), commit
  `a1ce047`, clean tree. Not merged — per the standing convention, that's
  the user's call.

## Merge status before Stage 18

`git log` on `develop` confirms Stages 9a–17 (through PR #26), round 3/4 UX
polish, the post-Stage-13 review, and the Budget tab's summary-card
restructure (PRs #27/#28) are all merged. 9c (Facebook sign-in) remains
blocked on Facebook Developer console setup — see SRS §11. This section's
older prose speculating about several of these being "pending merge" was
stale by the time Stage 18 started and is not reproduced here — see git
history directly if the exact PR-by-PR order ever matters.

## Stage 18 — first design abandoned (2026-09-08)

**Stage 18 (Recurring groups) — first design abandoned, rebuilt from
scratch (2026-09-08).** Originally built as "one expense doubles as the
group parent" (`parentExpenseId`/`defaultParentRecurringExpenseId`, a
tri-state paid cascade, archive/trash cascade-or-detach) — went through
many rounds of live-review fixes and even briefly landed on `develop` via
a squash-merged PR #29 (whose title, "docs: plan Stage 18...", undersold
what it actually contained — the full implementation, not just docs).
The user then decided the whole concept didn't match how they think about
grouping ("no me gusta, hagamos revert") and asked for a real named
**recurring group** container instead — Netflix/Disney+/etc. as members
of e.g. "Suscripciones", not one bill secretly standing in for the group.

Handled as a full rollback, not a patch: the abandoned work is preserved
at branch `claude/stage-18-parent-child-abandoned` (tip `1511d98`) for
reference; `develop` itself got a revert commit (`44ee62a`, undoing
`f2ad444`/PR #29) since that squash-merge had put the abandoned code there
too, not just on the feature branch; this branch was then reset onto the
now-genuinely-clean `develop`. See `docs/data-model.md` §11's changelog
(v1.6/v1.7) for the schema-level before/after.

The replacement — a `recurringGroups/{id}` container holding no
amount/date/paid state of its own, with the Payments Dashboard deriving a
combined total and overdue/upcoming/completed placement from its current
members — was built and verified (`tsc`/lint/tests) on branch
`stage-18-recurring-groups` (re-pushed there from
`claude/expense-grouping-categories-bxu05n` once that branch name turned
out to still be associated with the closed/reverted PR #29 — see its own
summary below for why). Several follow-up rounds landed on the same
branch/PR after the user's first live test: a real bug fix
(`firestore.rules` had no block for the new `recurringGroups` collection
at all, so every group-create attempt was silently denied) plus the
recurring-groups admin screen the user asked for — see the
`fix/recurring-groups-admin-and-rules-bug` summary below — followed by a
drag-and-drop-to-group interaction and several rounds of visual polish on
top of it. **PR #30** merged this whole branch into `develop`, along with
PR #31 (mobile-web bottom tab bar) and PR #32 (scroll-collapsing FAB).

## Stage 18 — Recurring groups (rebuilt design)

Second attempt at Stage 18, from scratch on a genuinely clean base — see
"Current stage" above for why the first design (one expense as group
parent) was abandoned and how the rollback was done (a real `git revert`
on `develop` itself, not just a reset of this feature branch, since the
abandoned design had briefly landed on `develop` via a squash-merged PR).

- **Schema**: new `users/{uid}/recurringGroups/{id}` collection
  (`src/types/firestore.ts`'s `RecurringGroup`) — `name` + the standard
  `TrashableLifecycle` fields only, no amount/date/paid state of its own
  (`docs/data-model.md` §11). `RecurringExpense` gained
  `recurringGroupId: string | null` (persistent default, inherited by
  every instance generated from it); `ExpenseRecordShared` (both
  `OneTimeExpense` and `RecurringExpenseInstance`) gained the same field
  directly, so a one-time expense or an already-generated instance can
  also be assigned/reassigned/cleared independently of its definition's
  default. No `firestore.rules` change — neither field is locked.
- **Store**: new `src/store/recurring-groups.ts` — plain CRUD + the same
  archive/trash/restore/purge lifecycle every other definition-like
  collection has, modeled directly on `recurring-incomes.ts` (the
  simplest existing example). No cascade logic anywhere — a group holds
  no state to cascade, which is the whole point of this redesign versus
  the abandoned parent/child model. New `setExpenseGroupId` in
  `expenses.ts` — a plain field update usable on either expense `kind`,
  since `recurringGroupId` is common to the `ExpenseRecord` union (unlike
  `skipped`/`skippedAt`, no cast needed).
- **Pure logic**: new `src/lib/recurring-groups.ts` —
  `computeGroupSubtotal` (sum of members' `amountInDefaultCurrency`),
  `groupBucket` (`'completed'` once every member is paid/skipped, else
  `'overdue'`/`'upcoming'` from its still-unpaid members — a partial
  payment leaves the group open, carrying its full membership rather than
  just the unpaid remainder), and `buildDashboardSections`, which runs
  after `payments-dashboard.ts`'s existing three-bucket grouping and folds
  each active group's members (gathered across all three buckets, since a
  partially-settled group can have members in more than one) into a
  single header entry. Unit tested in `recurring-groups.test.ts`.
- **Recurring generation**: `generateExpenseInstancesForDefinition` copies
  `recurringGroupId` straight from the definition onto each new instance —
  a direct copy, not the ID-synthesis trick the abandoned design needed
  (that existed only because its "parent" was itself a per-cycle
  instance; a `RecurringGroup` has one stable id forever).
- **UI**: `(tabs)/index.tsx`'s Dashboard renders one `Card` per group
  (name, member count, combined total, chevron-accordion revealing
  members — same expand/collapse idiom `category-budget-card.tsx` already
  established) alongside the existing plain-row cards for ungrouped
  entries; group members render with the exact same row markup as any
  other row (no visual nesting/connector work needed, since they're
  already contained inside the header's own accordion body). New shared
  `src/components/recurring-group-field.tsx` (a `Select` over active
  groups + inline "create new group" — used by `ExpenseForm`,
  `RecurringExpenseForm`, and a new `GroupPickerDialog` for the
  Dashboard's row-level "Grupo…" action) so the create-inline flow isn't
  built three times. Unlike the abandoned design, the group picker is
  wired into recurring-expense **creation**, not just edit
  (`ExpenseForm`'s `isRecurring` branch), since nothing about this model
  makes that harder.
- **tsc/lint/tests**: all clean — `npx tsc --noEmit` clean (the one
  pre-existing, unrelated `@/global.css` error, confirmed present on
  `develop` before this work), `npm run lint` clean, `npm test` 26/26
  suites, 207/207 tests (17 new, across `recurring-groups.test.ts` in both
  `src/lib/` and `src/store/`).
- Deliberately deferred, not silently dropped: no dedicated
  recurring-groups admin screen (rename/archive a group outside the
  create-inline flow) — see Known Issues. The Switch→Checkbox swap from
  the abandoned design's later live-review rounds was **not** carried
  forward (this rebuild restored the plain `Switch` from before that
  round) — flagged for the user to say whether they still want it
  reapplied on top of this redesign.
- **Not yet manually verified end-to-end on a device/browser** — do that
  before merging: create a group, add a recurring and a one-time expense
  to it, confirm the header's combined total and expand/collapse; mark
  one member paid (partial — header stays open) then the rest (header
  moves to completed); reassign/clear a member's group via "Grupo…";
  archive a member directly (no cascade prompt, unlike the abandoned
  design); confirm creating a new recurring expense with a group already
  shows it grouped on the Dashboard immediately.
- Committed to branch `claude/expense-grouping-categories-bxu05n` (off the
  reverted `develop`), clean tree — see git log for the commit hash.
  Re-pushed to a fresh branch, `stage-18-recurring-groups`, once the
  original branch name turned out to still be associated with PR #29
  (closed/merged, then reverted) — GitHub was showing that stale
  association, confusing for opening a new PR. **PR #30** opened from
  `stage-18-recurring-groups` into `develop`. Not merged — per the
  standing convention, that's the user's call.

## fix/recurring-groups-admin-and-rules-bug

Two items from the user's first live test of the branch above, both fixed
on the same `stage-18-recurring-groups` branch (pushed as a follow-up
commit to PR #30, not a separate branch):

- **Real bug found: `firestore.rules` had no block for the new
  `recurringGroups` collection at all** — every other collection
  (`recurringExpenses`, `currencies`, etc.) has one, but it was missed
  when this stage was built. Firestore denies reads/writes by default with
  no matching rule, so `addRecurringGroup` was throwing
  `permission-denied` on every attempt — this is what the user hit
  ("wasn't able to save the groups... didn't close"). Added a
  `recurringGroups/{id}` block mirroring `recurringExpenses`'s exactly
  (owner-only + the same `isValidNewLifecycle`/`isValidLifecycleTransition`
  state-machine checks) — no new validation logic needed, since
  `RecurringGroup` has no snapshot fields to lock the way `expenses`/
  `incomes` do. **Not yet deployed** to the live `lighthouse-budget-app`
  project — same as every prior rules change in this repo's history, that
  deploy (`firebase deploy --only firestore:rules`) is a manual step for
  the user to run, no `firebase` CLI available in this dev environment.
- **Real gap found alongside it: `RecurringGroupField`'s inline
  "create new group" flow had no error handling** — `handleCreate` awaited
  `addRecurringGroup` with no try/catch, so a rejected promise (this
  permission error, or any future failure) left `isCreating` stuck `true`
  forever with zero feedback — exactly the "didn't close" symptom, and it
  would have silently done the same for any other write failure even
  after the rules fix. Now wrapped in try/catch with a toast
  (`recurringGroups.createFailed`) and an `isSaving` guard disabling both
  buttons mid-request.
- **The actual "where do I manage groups" ask**: new
  `src/app/recurring-groups/index.tsx` — same active/archived-toggle +
  permanent-delete-confirm-`Dialog` pattern `categories/index.tsx` already
  established, plus inline rename via a second `Dialog`. `RecurringGroup`
  carries a real `'trashed'` state (unlike `Category`), but this screen
  deliberately doesn't expose it as its own step — "Delete permanently"
  calls `trashRecurringGroup` then `purgeRecurringGroup` in one action,
  since `firestore.rules` only allows purge from `'trashed'`; from the
  user's side it's a single confirm. Deleting a group never touches its
  members' own `recurringGroupId` — a member pointing at a since-deleted
  group id simply isn't in `buildDashboardSections`' `activeGroups` list,
  so it silently renders as a plain ungrouped row, same as an
  archived/trashed group's members already do (`src/lib/recurring-groups.ts`).
  Reached from a new "Recurring groups" section in Settings, same
  `Pressable`→`Card` row as Categories/Currencies.
- **tsc/lint/tests**: all clean — `npx tsc --noEmit` clean (the one
  pre-existing, unrelated `@/global.css` error), `npm run lint` clean,
  `npm test` 26/26 suites, 208/208 tests (unchanged — no new tests this
  round; the admin screen follows the existing convention of deferring
  UI-level coverage to manual verification, matching every other
  `*/index.tsx` admin screen in this codebase, none of which have a test
  file).
- **Still not manually verified end-to-end in a browser** — the rules fix
  in particular can't be confirmed working from `tsc`/`jest` alone, since
  it's Firestore's own server-side enforcement; needs the rules deploy
  above plus an actual create-a-group attempt against the live project.

## fix/expenses-tab-grouping

Extends the row-level grouping mechanism (the "Grupo…" row action and
grouped-header display) to the Expenses tab — raised by the user after the
Dashboard round shipped ("this is something that should also be available
for expenses and income, not just for the dashboard"). Scope, confirmed
via clarifying questions:

- **Income stays out of grouping entirely** ("Omitamos el income por el
  momento, basado en el punto de que normalmente no se agrupan") — nothing
  in this round touches `incomes`/`recurringIncomes`.
- **Both** Expenses-tab sections get grouping, not just "Una vez" — the
  user explicitly rejected a first draft that left "Recurrentes"
  untouched ("Recurrentes should be able to group too").
- **The "does a recurring group replicate each cycle?" concern turned out
  to already be solved, not a new gap** — confirmed in detail by the
  user's own explanation: a recurring definition's own `recurringGroupId`
  (set via its form's "Grupo" field, or this tab's "Grupo…" action)
  already copies onto every instance
  `generateExpenseInstancesForDefinition` generates, each cycle,
  automatically (built in the original Stage 18 rebuild). An instance's
  (or one-time expense's) own `recurringGroupId`, set ad hoc via the
  picker, is a separate, visualization-only override that never writes
  back to the definition — "el grupo es justamente esto, una utilidad de
  visualización a nivel de UI." No code change was needed for this part;
  it already worked as intended.

**Why generalized, not copy-pasted a third time**: a "Recurrentes" row is
a `RecurringExpense` *definition* — no `paid`/`date`/`skipped` (a
definition is never itself "paid"; only its generated instances are), so
it can't reuse the Dashboard's row component as-is, and its group
subtotal means something different ("this group's combined monthly
amount," not a per-cycle actual/expected total). But the actual grouping
math — subtotal, bucket membership — only ever touches four fields (`id`,
`categoryId`, `amountInDefaultCurrency`, `recurringGroupId`), identical in
shape across `PaymentRow` and a definition. With three call sites now
needing this (Dashboard, "Una vez", "Recurrentes"), this crosses this
project's own "don't extract until 3+ occurrences" DRY line for real.

- **`src/lib/recurring-groups.ts`**: introduced `GroupableItem` (the
  four-field structural type above); `GroupSection<T>` is now generic.
  `DashboardBucket`/`buildDashboardSections` stay `PaymentRow`-specific —
  the three-bucket (overdue/upcoming/completed) concept only makes sense
  for actual payment rows, not a definition that's never "paid." New
  `groupRowsIntoSections<T extends GroupableItem>` — the single-list
  equivalent the Expenses tab's flat sections use — shares its
  gather-members-by-group-id loop with `buildDashboardSections` via one
  new internal helper (`gatherMembersByGroupId`) so that part isn't
  duplicated either.
- **`src/components/payment-row-item.tsx`/`group-header-row.tsx`**:
  extracted out of the Dashboard's previously-inline row-rendering
  closures so the Expenses tab can render identical markup — required,
  not optional, since `GroupHeaderRow`'s reanimated accordion chevron
  can't be called from inside a `.map()` callback (Rules of Hooks) as a
  plain function.
- **New `src/components/recurring-definition-row-item.tsx`** —
  `RecurringDefinitionRowItem`, the "Recurrentes" row content (name, due
  day, amount, `BudgetRecommendationBadge`, its existing Edit/Archive/
  Delete `OverflowMenu` plus a new "Grupo…" item). Also exports
  `GroupableRecurringExpense` (a `WithId<RecurringExpense>` plus a
  computed `amountInDefaultCurrency: amount * exchangeRateToDefault`
  field — no separate adapter class, just an inline computed field) and
  `toGroupableRecurringExpense`, both reused by `expenses.tsx`.
- **`(tabs)/expenses.tsx`**: both sections rewired.
  - **"Una vez"**: one-time expenses now go through the new
    `expenseToPaymentRow` (factored out of `payments-dashboard.ts`'s
    `buildPaymentRows`, which now calls it too — one mapping, not two) +
    `groupRowsIntoSections` + a new "Grupo…" `OverflowMenu` item + the
    existing `GroupPickerDialog`. **Side effect, not separately
    requested**: reusing `PaymentRowItem` upgrades this section's amount
    display from plain `formatCurrency` to `formatCurrencyWithConversion`
    (shows the default-currency equivalent when a row's own currency
    differs), matching the Dashboard — a natural consequence of sharing
    the component.
  - **"Recurrentes"**: each active definition wrapped via
    `toGroupableRecurringExpense` + `groupRowsIntoSections` +
    `updateRecurringExpense(id, { recurringGroupId })` (already
    existed — no new store function) + a new "Grupo…" `OverflowMenu`
    item. Group header's subtotal is the group's combined *monthly
    amount* (each member's `amount * exchangeRateToDefault`), not a
    per-cycle actual — a real difference from the Dashboard's group
    subtotal, documented inline in `recurring-definition-row-item.tsx`.
  - Both sections' "Grupo…" pickers share one `GroupPickerDialog`
    instance (only one can ever be open at a time) — grouping a one-time
    expense and grouping a recurring definition are unrelated actions
    that happen to share a `recurringGroups` collection and UI pattern,
    not a single combined flow.
- **tsc/lint/tests**: all clean — `npx tsc --noEmit` clean, `npm run
  lint` clean, `npm test` 27/27 suites, 230/230 tests; no new tests for
  the Expenses-tab wiring itself or the extracted components, consistent
  with this project's convention of deferring UI-level coverage to manual
  verification.
- **Could not manually verify end-to-end in this session** — no real
  Firebase project credentials in this dev environment (`.env` only has
  `.env.example` placeholders). **Do this before merging**, on both the
  Expenses tab's "Una vez" and "Recurrentes" sections: group two rows via
  "Grupo…" (both grouped), confirm a "Recurrentes" definition grouped
  this way shows its next-generated instance already grouped on the
  Dashboard with no extra step (the "replication" behavior confirmed to
  already work, per above); confirm the Dashboard itself is unchanged
  after the `PaymentRowItem`/`GroupHeaderRow` extraction (paid toggle,
  skip, archive/delete all still behave identically).

## Code-quality cleanup pass

The user asked for a code review over this whole branch (`stage-18-recurring-groups`
vs. `origin/develop`, 42 files/~3,900 lines at the time) to cut duplication,
dead code, and over-engineering. Ran three parallel read-only audits (core
group logic, screen-level UI wiring, store/lib/types + i18n), each
grepping real call sites rather than assuming. Verdict: the branch was
unusually disciplined already — most extractions were already justified by
genuine 3+ call sites with inline reasoning, and several things that looked
suspicious turned out to be self-documented as intentional. What survived
scrutiny, all applied:

- **`src/store/expenses.ts`**: removed dead `recurringGroupId` type
  surface from `NewExpenseInput`/`EditableExpenseFields` — confirmed via
  grep that no call site (`expenses/new.tsx`, `quick-expense.tsx`,
  `expenses/[id]/edit.tsx`) ever populates it; `setExpenseGroupId` is the
  only real path, and the old `EditableExpenseFields` Pick let a future
  `updateExpense` caller silently bypass that single-writer intent.
  `addExpense` now hardcodes `recurringGroupId: null` at creation.
- **`src/lib/recurring-groups.ts`**: folded `gatherMembersByGroupId`'s
  two-pass `groupedRowIds` computation (a separate
  flatten-then-map after the main loop) into the same loop that already
  visits every grouped row once.
- **`src/app/(tabs)/expenses.tsx`**: extracted a local
  `renderGroupSections` helper, mirroring `(tabs)/index.tsx`'s existing
  `renderGroupSection` pattern — the "Recurrentes" and "Una vez" sections'
  group-rendering JSX (Card → GroupHeaderRow → expand → Divider → row) was
  structurally identical, differing only in which row component gets
  plugged in. Removed ~25 lines of duplication; verified the
  diff is behavior-preserving (same props reach the same components, just
  through the shared function).
- **Closed two real test gaps**: `groupRowsIntoSections` (used by both
  Expenses-tab sections) had zero direct tests despite
  `buildDashboardSections`/`computeGroupSubtotal`/`groupBucket` all being
  covered — added a `describe` block mirroring the existing fold/filter/
  empty-group cases. `setExpenseGroupId` (a new store action) had no test
  at all, unlike every sibling store action in this feature — added one.
- **Explicitly left alone** (considered, not worth the churn):
  `expenses/[id]/edit.tsx`'s `recurringGroupId` in `initialValues`
  (already self-documented as intentionally kept for a future edit-path
  change).
- **tsc/lint/tests**: all clean — `npx tsc --noEmit` clean, `npm run
  lint` clean, `npm test` 27/27 suites, 236/236 tests (6 new: 4 for
  `groupRowsIntoSections`, 2 for `setExpenseGroupId`; zero regressions,
  as expected since every change is either dead-code removal, a pure
  refactor, or a type-level narrowing of fields nothing populated).

## Drag-and-drop-to-group rolled back (2026-09-20)

**Drag-and-drop-to-group rolled back in full (2026-09-20), at the user's
explicit request** — the drag-to-group interaction (dragging one expense
row onto another to group them, Android-home-screen style) was removed
completely: `src/lib/drag-drop-groups.ts`, `src/hooks/use-row-drag-and-drop.ts`,
`src/hooks/use-group-drag-orchestration.ts`,
`src/components/draggable-row-container.tsx`, and
`src/components/ui/drag-handle.tsx` are deleted outright, along with
their tests and every drag-specific prop/import/comment across
`GroupHeaderRow`, `PaymentRowItem`, `RecurringDefinitionRowItem`, and the
Dashboard/Expenses screens. `GestureHandlerRootView` is no longer wrapped
around the root layout — it was added solely to support this feature (see
git history predating Stage 18: `react-native-gesture-handler` itself was
already a dependency from the initial Expo scaffold, just unused in app
code until the drag feature, so the package stays installed but nothing
in `src/` imports it anymore). The **named-group container model itself
is unaffected and stays fully intact**: creating/renaming/archiving a
`recurringGroups/{id}`, assigning a row to one via the "Grupo…" row
action (`GroupPickerDialog`/`RecurringGroupField`), the group header's
expand/collapse accordion and combined-subtotal display, and the
recurring-groups admin screen are all unchanged — only the drag gesture
as an alternate way of doing the same assignment is gone. `GroupableItem`
(the structural type shared by `PaymentRow` and a
`RecurringExpense`-derived row) now lives directly in
`src/lib/recurring-groups.ts`, since `drag-drop-groups.ts` no longer
exists to hold it. `tsc`/lint/tests all clean after the rollback (26/26
suites, 214/214 tests — down from 236 with the 22 drag-only tests in the
deleted `drag-drop-groups.test.ts` removed, no other test changes
needed). Done on branch `claude/rollback-drag-drop-f5bzl1`.

## Presupuesto (Budget tab) redesign (2026-09)

**Presupuesto (Budget tab) redesign complete (2026-09)** — phases 1–8,
PRs #34–#40 plus the closeout; see its summary below and
`.claude/design/pages/01-presupuesto.md`. Further page redesigns will follow
the same pattern: a spec + prototype per page under `.claude/design/`.

Re-skin plus behavior changes of the Budget tab, driven by the design spec
and v9 prototype in `.claude/design/` (`pages/01-presupuesto.md`,
`prototypes/presupuesto-v9.html`). Delivered in 8 phases, PRs #34–#40 plus
this closeout; every owner decision is recorded as D1–D15 in the spec's §12
table, which is the place to look for *why* something works the way it does.

- **Pure logic** in `src/lib/budget-status.ts` (unit tested): summary
  figures, per-category actual/pending, status (`over`/`mayExceed`/`exact`/
  `ok`/`none`), ordering, attention count, this month's movements
  (`categoryMovements`, D9), and the category budget suggestion
  (`suggestCategoryBudget`, D10). `isPaidInCycle`/`isPendingInCycle` are the
  single source for "spent" and "left to pay" everywhere on the screen.
- **Standard estimate** (`src/lib/estimate.ts`, D12): `robustAverage` =
  Tukey 1.5 × IQR outlier exclusion (from 4 values) + average. Used by the
  category suggestion *and* the recurring 6-month recommendation average
  (FR-6a) — use it for any new estimate rather than a plain average.
- **UI**: summary card with an ⓘ help sheet; compact category cards with
  status bars/chips; detail with status/projection lines and "This month's
  movements" (recurring shown with a ↻ icon; D11 folded the old "Recurring"
  section into it); Set/Adjust budget sheet with the suggested budget and an
  inline ⓘ (D13); v9 visual alignment (D14).
- **Shared components built here**: `ActionSheet` (bottom sheet,
  `src/components/ui/action-sheet.tsx`), toast actions (`showToast(message,
  { actions })` — D15 made a toast with actions stay until acted on or closed;
  the Ingresos redesign, fase 2, changed that: action toasts now stack, each
  expires after 15 s on its own timer, and they close on page change.
  Informational toasts are unchanged — single, 2.5 s),
  `Chip size="small"`, `SectionHeader trailingText`, `BudgetMovementRow`,
  `SuggestedBudgetRow`. `BudgetRecommendationBadge` got the v9 look and
  Undo/Edit toasts (guarded by `canRevertRecommendation`) — this also
  changed it on the Expenses tab.
- **Global re-skin (post-closeout, D16)**: the v9 palette, typography and
  card style are now the app-wide theme (`src/constants/theme.ts` — adds
  `*Surface` tint tokens, `successFill`, `dangerBorder`; system font stack
  in `src/global.css`; 400/500 weights and a 22px page title in
  `ThemedText`; hairline-bordered 12px `Card`). Other pages only inherit
  these tokens — their own layout changes come in each page's redesign
  cycle. Budget-only follow-ups: signed summary figures
  (`formatSignedCurrency`), month subtitle (`ScreenHeader subtitle`), chips
  with icons (`Chip icon`), 6px bars, and an `ExpandChevron` that swaps
  icons instead of rotating (`SymbolView` ignores `style` on web, so the
  old rotated chevron always pointed right there).
- **No data-model or `firestore.rules` changes.** Writes from this screen
  (set/adjust budget, accept/keep recommendation) are not awaited, so they
  work offline; a real rejection shows an error toast.
- Manual verification was done on the Vercel preview with a dedicated test
  account, plus Playwright on local seeded data during development.

## Ajustes (Settings) redesign (2026-09)

**Ajustes (Settings) redesign complete (2026-09)** — phases 1, 2a, 2b,
PRs #45–#47, plus the web-routes fix (#48) and this closeout; see its
summary below and `.claude/design/pages/02-ajustes.md`. Only open item it
leaves: the owner still has to enable the Firestore TTL policy (see Known
Issues).

Settings root and every sub-screen rebuilt from the spec and v2 prototype
in `.claude/design/` (`pages/02-ajustes.md`, `prototypes/ajustes-v2.html`).
The spec's §12 table (D-AJU-1..12) records every owner decision — look
there for *why*.

- **Write-on-change, no Save button** (fase 1, PR #45, D-AJU-1 — reverses
  Stage 10's single Save on purpose). Each control writes through
  `saveSettings(patch)` (`src/features/settings/save-settings.ts`):
  fire-and-forget like every other offline-first write, error toast on a
  real rejection. Default currency, language and trash retention open
  bottom sheets; theme is a `SegmentedControl`; the reminders lead-days
  stepper is debounced (`src/lib/debounce.ts`); `reminders.timeOfDay` is
  new (D-AJU-5). Changing the default currency never rewrites existing
  records (RN-AJU-8); its side effects (mark currencies/recommendations
  stale) are unchanged.
- **Sub-screens re-skinned** (fase 2a, PR #46): Currencies (add/edit/remove
  in sheets, translated names, pending-record counts — the old
  `currencies/new` and `currencies/[code]/edit` routes are gone), Categories
  and the category form (duplicate-name/negative-budget validation, "Use
  suggested", discard-changes sheet — D-AJU-9), Recurring groups, Archive
  and Trash (confirmations in `ConfirmRecordsSheet`, D-AJU-11).
- **Recurring groups follow the category rule** (D-AJU-6): deleted only
  when nothing references them in any state, otherwise only archived; they
  never go through Trash. Archive now lists groups, and a new `unarchiveX`
  path (`unarchiveTransition` in `lifecycle-transitions.ts`) fixed a
  pre-existing bug where Archive's Restore threw for archived records.
- **Tabler icons for categories** (fase 2b, PR #47, D-AJU-8):
  `@tabler/icons-react-native` with per-icon imports, 30 keys in
  `src/constants/category-icons.ts`; existing emojis keep showing until the
  category is edited. See the tech-stack "Category icons" entry.
- **New shared pieces**: `SegmentedControl`, `ActionSheetItem`,
  `SheetButtons`, `ConfirmRecordsSheet`, `DiscardChangesSheet`, and
  `SettingsCard`/`SettingsRow`/`SettingsSectionTitle`/`OptionRow` under
  `src/features/settings/`.
- **Out-of-scope fix done alongside** (PR #48): refresh/direct links on any
  web URL on Vercel, plus the mobile-web bottom bar drifting on scroll —
  see "Web routes on Vercel" above for the standing requirement it added.
- **No data-model or `firestore.rules` changes.** `docs/data-model.md` §13's
  TTL checklist gained `recurringGroups`.
- **tsc/lint/tests at closeout**: `npm test` 35/35 suites, 313/313 tests.

## Historial (History tab) redesign (2026-09-30)

**Historial (History tab) redesign built in one phase (2026-09-30)** on
branch `feat/history-redesign`, pending the owner's review and merge — see
`.claude/design/pages/03-historial.md` + `prototypes/historial-v2.html`.
Owner decisions this round, overriding the spec where they differ: the
prototype is the visual source of truth; History is **read-only** — the
detail sheet shows the record but has no edit/undo/reactivate actions
(spec §6.1's actions and all of §6.2 dropped), so no store or
`firestore.rules` changes. Real data replaces `sampleMonthlyTotals`
(deleted). **The chart was redesigned with the owner after v2** — see
`.claude/design/prototypes/historial-v3-grafica.html`, which supersedes
v2's chart: per month, income and expense bars (by `paidDate`) plus a mark
at that month's budget; a dotted line and a tile at the **suggested
budget** = `robustAverage` (Tukey IQR, D12) of total monthly spending over
the last 6 closed months, ignoring months with no spending — "what a
month really costs" — next to the current budget and the gap between
them; tapping a month shows its figures vs. budget. The budget is an
**effective budget** (`computeEffectiveBudget`): each expense category's
own `monthlyBudget`, or — when it has none — its suggested budget
(`suggestCategoryBudget`, D10), so logging expenses without setting any
budget still gives a full comparison; the tile shows "set + estimated"
and a hint links to Categories while any category is estimated. All in
`src/lib/history-chart.ts` (`buildHistoryChart`).
Rows are grouped by `paidDate` (skipped rows by due date) —
`src/lib/history-ledger.ts`; search (name + category, accent-insensitive)
and the type filter live in `src/lib/history-filters.ts`; UI pieces in
`src/features/history/`.

## Ingresos (Income tab) redesign (2026-10)

**Ingresos (Income tab) redesign built in four phases (2026-10)** on branch
`claude/tender-meitner-02li70` (PR #54), pending the owner's review and merge —
see `.claude/design/pages/07-ingresos.md` (its §10 records the owner's
decisions) + `prototypes/ingresos-v1.html`. Fase 1: searchable category
picker with inline create (`CategoryCombobox` — since replaced by the sheet-based
`CategoryPicker`, Gastos redesign fase 6 — and `CategoryCreateSheet`, reusing
`CategoryForm`; the picker itself became `CategoryPicker`, a sheet, in the Gastos redesign; `createCategory` returns the id at once so it works offline).
Fase 2: stacked toasts with actions, 15 s each, closed on page change
(`src/store/toast.ts`). Fase 3: list rows and archive/delete with the "what
about this month's payment?" sheet and Undo (`src/features/income/`,
`src/store/stop-income.ts`); the recurring total uses the real occurrences
of the month (`src/lib/income-list.ts`). Fase 4: `RecurringIncome` gained
optional `fixedAmount` and `recurrenceEnd` (a last month, or N payments whose
"left" is derived from the schedule, `src/lib/recurrence-end.ts`);
generation stops at the end and archives the definition; the recurring form
(`recurring-income-form.tsx`) has frequency, fixed amount, end, "starts" and
"apply to this month too". No `firestore.rules` change; `docs/data-model.md`
§5 documents the fields. Verified by hand on the web build (local Metro +
Playwright against the live project, `test@me.com` test account; every
record created was deleted afterwards): create/edit/stop flows, stacked
toasts + Undo, close-on-navigation, category create-from-picker, and
offline create. Not verified on iOS/Android.
Open follow-ups: the Dashboard doesn't read `fixedAmount` yet (owner will
redo the Panel); a currency or frequency change always starts with the next
payment. `addRecurringIncome` is now local-first (client-side id via
`newDocumentId`, written with `setAt`): found while testing that it awaited
the server ack, so Save hung offline — fixed alongside `createCategory`.
`RecurringGroupField`'s `addRecurringGroup` still awaits the ack and should
hang offline the same way (not touched, not verified).

## Gastos (Expenses tab) redesign (2026-10-03)

**Gastos (Expenses tab) redesign, fases 1–6 built (2026-10-03)** on branch
`claude/budget-app-business-rules-b0al4b`, pending the owner's review — spec in
`.claude/design/pages/06-gastos.md` (§3 holds the business rules, §8 the six
phases) + `prototypes/gastos-v1.html`. No "Etapa A": each
field lands in the phase that needs it. Fase 1: `src/lib/money.ts`
(`roundMoney`, decimals per currency via `CurrencyDefinition.decimals`, rates
never rounded), applied where the expense stores save amounts. Fase 2:
`RecurringExpense` gained optional `fixedAmount`, `isStatementRemainder`,
`statementTotal`, `recurrenceEnd`; the statement remainder's amount is derived
(`src/lib/statement-remainder.ts`), generation honors the end and archives the
definition, and both recurring forms share `RecurringRulesFields`. Fase 3:
"also apply to this month" on the recurring edit form and the "Grupo…" picker
(`applyChangeToOpenInstance`, `src/lib/expense-instances.ts`; the instance's
locked `budgetedAmount` is untouched, the new amount goes in `amount`), the
remainder's instance follows its group (`syncOpenRemainderInstances`), and
archiving/deleting a recurring expense with an open instance asks what to do
with it (`StopExpenseSheet`, `src/store/stop-expense.ts`) with an Undo toast,
also for one-time expenses. Fase 4: the recurring row follows the prototype
(due day · fixed/variable/remainder, category · end, `≈`, default-currency
equivalent; tapping opens the edit form), section headers show count and
monthly total, and each group header has a ⋮ menu — rename / archive (Undo) /
delete only when the group has no members, in any state — shared with the
Recurring groups screen (`GroupManagementSheets`). No `firestore.rules`
change; `docs/data-model.md` §5–§6 document it. Not verified in a browser (no
Firebase credentials in the dev environment) — only `tsc`/lint/jest and a
clean web export. One-time rows still use the Dashboard's `PaymentRowItem`
(spec §4.4's anatomy is left for the owner's Panel redesign, which shares it).
Fase 5: the expense forms (`ExpenseForm`, `RecurringExpenseForm`) ask via
`DiscardChangesSheet` before dropping unsaved edits (`useDiscardGuard`), and
group moves (recurring and one-time) and "mark paid" on the Expenses tab now
show an Undo toast. Fase 6: every expense and income form (and quick expense)
picks its category through `CategoryPicker` — a field that opens a bottom sheet
with the search box on top and the list under it, "Create '…'" included —
replacing both `CategoryCombobox` (Ingresos, now deleted) and the plain
`Select` the expense forms used. Verified by hand on the web build with
Playwright against the live project (`test@me.com`, records prefixed `ZZ_TEST`,
deleted afterwards): fases 2–6 (remainder derivation and its sync, apply to
this month, stop sheet + Undo, group menu, group-move Undo incl. losing the
remainder role, discard sheet, category sheet incl. inline create). Only
unit-tested, not exercised live: the end-of-recurrence row text ("Quedan N
pagos"), foreign-currency rows, and rounding of a typed amount. Not
verified on a phone: whether the sheet rises above the soft keyboard
(`ActionSheet`'s `KeyboardAvoidingView`, see the ActionSheet Known Issue) —
the search field autofocuses only on web for that reason.

## Panel redesign, fase 1 (2026-10-03)

**Panel (Dashboard) redesign, fase 1 built (2026-10-03)** on branch
`claude/lucid-euler-77vwgi` (PR #56, which also carries the Firestore deploy
workflow), pending the owner's review — spec in
`.claude/design/pages/05-panel.md` (its §17 records the owner's decisions and
the four-phase plan) + `prototypes/panel-v4.html`. Fase 1 = loose rows, summary
strip, section headers and the ⋮ menu; no new payment logic. New:
`src/lib/payment-summary.ts` (section totals/counts, the strip's figures,
relative due status, "moved to Completed" transitions — unit tested),
`src/components/payment-row-menu.tsx` (the ⋮ bottom sheet; callers only pass
which actions apply), `src/features/payments/payment-summary-strip.tsx`.
`PaymentRowItem` was rewritten (shared with the Expenses tab's "Una vez"
rows) and now renders content only — the card around it is the caller's;
`CategoryIconCircle` gained a `tone`. Behavior changes: archive/delete in the
Panel is for one-time rows only (a recurring instance is skipped instead,
RN-PAN-E2), skip/archive/delete show an Undo toast, Completados is
collapsible, an overdue income in the strip reads "N days overdue". Not done
yet, by design: the edit sheet and "Editar recurrente…" (not assigned to a
phase), `≈` for variable recurring amounts and `fixedAmount` (fase 3), groups
(fase 2), "Agrupar" (fase 4). The `?? 'GTQ'` settings fallback was left as is
(same pattern in ten files). Checked on the web build with Playwright against
sample rows, with Firebase blocked (no data written anywhere); not checked
with real data, nor on iOS/Android.

## Panel redesign, fase 2 (2026-10-04)

**Panel (Dashboard) redesign, fase 2 built (2026-10-04)** on branch
`claude/lucid-euler-77vwgi` (fase 1 is merged), pending merge — groups on the
Dashboard, per `.claude/design/pages/05-panel.md` (§17 lists the adjustments
to the phases). New: `summarizeGroup` (`src/lib/payment-summary.ts`: total
without skipped members, "N of M paid · K skipped", progress, state summary),
`PaymentGroupCard` + `PaymentGroupMenu` (`src/features/payments/`),
`PaymentRowItem variant="member"` (round pay/undo/reactivate control), and
`PaymentRow.definitionId`. `computeGroupSubtotal` now leaves skipped members
out (also on the Expenses tab, where nothing is ever skipped). Group ⋮ menu:
rename (reuses `GroupManagementSheets`) and "dissolve this month"; member
menu: "remove from group" (this month only; disabled for a statement
remainder) and "Edit recurring…"; moving a row into a group offers "keep in
future months" (writes the definition) and Undo. Moved to fase 3: the group's
"mark all/remaining paid" button and the edit sheet (both need the payment
sheet and the rules change). Verified on the web build with sample groups
and Firebase blocked; not with real data, nor on iOS/Android.

## Panel redesign, fase 3 — rules first (2026-10-04)

**Panel (Dashboard) redesign, fase 3 — rules first (2026-10-04)** on branch
`feat/panel-fase-3-rules`: `firestore.rules` now lets `currency` and
`exchangeRateToDefault` on `expenses`/`incomes` change **only while the record
is unpaid** (`rateIsOpenOrUnchanged`) — the Panel will derive the real rate
(charged / native amount) when a payment is confirmed (decision #1 in
`.claude/design/pages/05-panel.md` §17). Once paid they are locked as before
(FR-16), and an undo can't change them in the same write. Covered by new
emulator tests (`npm run test:rules`, 41/41) and documented in
`docs/data-model.md` §6/§8 (v1.11). Merging to `develop` deploys the rules with
`.github/workflows/deploy-firestore.yml`; the app code that depends on them
(`ConfirmPaymentSheet`, branch `feat/panel-fase-3a-pago`) must only be released
after that deploy finishes.

## Panel redesign, fase 3a — paying (2026-10-04)

**Panel (Dashboard) redesign, fase 3a — paying (2026-10-04)** on branch
`feat/panel-fase-3a-pago` (fases 1, 2 and the rules are in `develop`). `ConfirmPaymentSheet`
(`src/features/payments/`) replaces `ConfirmAmountModal`: it confirms a
payment when the row is a foreign currency, a variable recurring or the
statement remainder (`needsConfirmation`), derives the payment's own exchange
rate from what was charged, warns when it is >15 % off the configured one, and
in group mode works the remainder out from the typed statement total. All the
arithmetic is in `src/lib/payment-confirmation.ts` (unit tested);
`usePaymentFlow` decides direct-vs-sheet and does the writes (`settleExpense`/
`settleIncome` store amount, currency, derived rate and `rateSource:
'manual'` in one write — the amount parameter of `setExpensePaid`/
`setIncomeReceived` is gone). The Panel now reads `fixedAmount` (`≈` on
variable amounts), has "Pagar otro monto…", the group's "mark all/remaining"
button, and "It's fixed, don't ask again" after 3 payments at exactly the
budget (writes the definition). The statement total typed when paying the
remainder is **not** saved on the definition: the real history lives in the
paid instances. Checked on the web build with sample data and Firebase
blocked; not with real data, nor on iOS/Android. Still to do: the edit sheet
(3b) and "Agrupar" (fase 4).

## Statement remainder — budget recommendation (2026-10-04)

**Statement remainder — budget recommendation (2026-10-04)** on branch
`feat/remainder-recommendation` (off `develop`; no schema, rules or index
change). The remainder now gets the same recommendation as any recurring bill,
about its **statement total** instead of its (derived, stored-as-0) amount: the
evidence is the group's real monthly totals (everything paid in the group by
`paidDate`, last 6 closed months, months without payments skipped —
`src/lib/statement-recommendation.ts`), fed through the same
`computeBudgetRecommendation` (robust average, 10 % and more than Q20). Accept
writes `statementTotal` (never `amount`), Undo restores it
(`budgetedFigure`/`budgetedFigurePatch`, `src/lib/budget-recommendation.ts`);
the badge reads "group 6-month avg vs statement total". Recomputed when any
payment in the group changes (`recomputeIfRecurringInstance`) and when its
statement total is edited. Making an expense a remainder clears its old
suggestion. Not exercised against the live project.

## Panel redesign, fase 3b — edit sheet (2026-10-04)

**Panel (Dashboard) redesign, fase 3b — edit sheet (2026-10-04)** on branch
`feat/panel-fase-3b-hoja-edicion` (fase 3a is in `develop`). "Editar" on a Panel row now opens
`EditRowSheet` (`src/features/payments/`) instead of the old edit screen
(`/expenses/[id]/edit` and `/income/[id]/edit` stay for Gastos/Ingresos). What
may change is in `src/lib/panel-edit.ts` (unit tested): a one-time row, all of
its fields; a recurring instance, amount and date only (name and category are the
definition's) plus a note and an "Edit recurring…" button; a **paid** row, the
date only (decision #2 — to fix an amount, undo the payment first). A foreign row
also edits the charged amount, which follows the native one until typed and gives
the derived rate; the rate is rewritten only when the amount really changed.
`editExpense`/`editIncome` write it (the rate fields are writable only while
unpaid, the fase 3 rules); an instance's locked `budgetedAmount` is never
touched. Checked on the web build with a temporary preview page and Firebase
blocked; not with real data, nor on iOS/Android. Still to do: "Agrupar" (fase 4).

## Panel redesign, fase 4 — Agrupar mode (2026-10-04)

**Panel (Dashboard) redesign, fase 4 — "Agrupar" mode (2026-10-04)** on branch
`feat/panel-fase-4-agrupar` (fases 1–3b are in `develop`). The header's
"Agrupar" button turns on a mode where the loose pending expenses get a checkbox
(`isSelectableForGrouping`, `src/lib/group-mode.ts`: never income, settled rows,
rows already in a group or the statement remainder) and `GroupModeBar` shows the
new group's name, the count and "Crear grupo". Creating needs 2+ rows and a name
(`validateGroupCreation`), makes the `RecurringGroup` (new local-first
`createRecurringGroup`, so it works offline) and moves the rows into it **this
month only** (RN-PAN-D14); the toast offers "Mantener en los próximos" (writes
the recurring definitions' default group) and Undo, which also removes the group
(new `deleteRecurringGroup`, the trash+purge pair the Recurring groups screen
already used, now shared). The Panel redesign is complete with this phase.
Checked on the web build with a temporary preview page (bar + selectable rows)
and Firebase blocked; the create/undo flow is only unit-tested at the logic
level, not exercised end to end, nor on iOS/Android.

## Stage 19 — Balance adjustment (2026-10-04)

**Balance adjustment (FR-22, Stage 19) — built (2026-10-04)** on branch
`ccr-c853e9b1-ce33v1`, PR into `develop` pending the owner's review. The Budget
tab's *Overall balance* has no opening balance, so unrecorded spending makes it
drift from the real account. A link under it ("Ajustar balance al saldo real")
opens `BalanceAdjustmentSheet` (`src/features/budget/`): the user types the real
balance and the difference is saved as an already-paid one-time expense (real
below app) or income (real above), in a hidden category. Mockup:
`.claude/design/prototypes/ajuste-saldo-v1.html`. The only schema change is an
optional `Category.isAdjustment` (`docs/data-model.md` §4): the hidden category
(id `balance-adjustment`, "Sin registrar") is stored **archived**, so every
picker and the Budget/History category logic already skip it; Settings →
Categories and the Archive screen filter it explicitly. No new field on
expenses/incomes, no `firestore.rules` or index change. The last adjustment is
the newest active record in that category (`findLastAdjustment`); it can be
edited (amount only — an expense can't become an income) or deleted (Trash,
with Undo) from `EditAdjustmentSheet`. Pure logic in
`src/lib/balance-adjustment.ts` (unit tested), writes in
`src/store/balance-adjustment.ts` (not awaited, offline-first). Deviation from
the mockup: the real Budget tab has no global "movements" list, so the edit
entry point is the "Último ajuste · Editar" link only. Adjustments do show in
History and as a completed row in the Panel, and count in History's monthly
totals. Checked on the web build with a temporary preview page and Firebase
blocked (both sheets, live difference); not with real data, nor on iOS/Android.
Known limit: the real-balance field can't take a negative number (the shared
amount input strips "-"). Owner review, round 1: the blue "Ajustar balance"
link hides while an adjustment exists (the "Último ajuste · Editar" link takes
its place) and returns once it is deleted — so a second adjustment means
deleting the last one first; the edit sheet's notes sit flush with the field
and closer together. Round 2: the blue box is collapsible — collapsed it shows
only the question ("¿No coincide con tu cuenta?") with a chevron, and tapping
it reveals the action line that opens the sheet; less space above it too.
Round 3 (after merging PR #64): a +Q 19,816.50 adjustment, made to bring an
Overall balance of −Q 7,853.26 up to the real Q 11,963.24, showed up as
"received this month". Adjustments now move **only the Overall balance**:
`computeBudgetSummary` leaves the adjustment category out of every monthly
figure (received, paid, current balance, still to pay/receive, projected) and
keeps it in `overall`; the sheet's explanation says so. This reverses the
approved mockup's "Pagado/Saldo actual change too" for expense adjustments as
well — one rule for both directions. Left as is: the projected balance still
starts from the month's current balance, not from the Overall balance.

## Budget summary card — opening balance + projection (2026-10-05)

**Budget summary card — opening balance + collapsible projection (2026-10-05)** on
branch `ccr-871ad464-7ovmsb`, mockup `.claude/design/prototypes/saldo-actual-v2.html`
(owner-approved). The card now reads **Opening balance + Received − Paid =
Current balance** (the old "Overall balance", whose footer row is gone).
`computeBudgetSummary` gained `opening` (= `overall` − the month's net) and
`projected` now starts from `overall`, not the month's net. Below it a toggle,
collapsed by default, hides the projection row (renamed "To pay / To receive",
"Projected balance · at month end") **and** the balance-adjustment link, which
moved inside it. Balance adjustments now also move the opening, current and
projected balance (never received/paid). Deviation from the mockup: the
open/closed state is not remembered between visits (no per-device preference
store exists yet). Unit-tested; not checked on a device or in a browser.

## Panel — compact rows + detail sheet (2026-10-05)

**Panel (Dashboard) — compact rows + detail sheet (2026-10-05)** on branch
`ccr-871ad464-7ovmsb`, mockup `.claude/design/prototypes/panel-v6-compacto.html`
(owner-approved; v5/v7 were tried and dropped). A row is now name + amount and,
only while pending, the relative time ("Venció hace N días" / "Vence hoy" /
"En N días" — the date is gone from the list). A round control on the left pays,
undoes or reactivates for **every** row (it replaces the category icon, the wide
"Marcar como pagado" button and the ✓ on paid rows); tapping the rest of the
row opens `PaymentRowMenu`, now a detail sheet laid out like the mockup (category
icon + name + amount header with no title bar, hairline-separated facts, the main
button, then plain text actions with ›): due or paid date, status, category, kind
(recurring/one-time, monthly for expenses, variable), group, the foreign-currency
equivalent, the main pay/undo button and the **same actions the old ⋮ menu had**
(unchanged, each still only where it applied — "Pagar otro monto…" only for a
fixed recurring in the default currency). The ⋮ is gone from rows (the group
header keeps its own). Loose rows share one card per section with hairlines,
no red outlines; `BucketHeader` shows the section total large. The group card
moved "N of M paid · left Q…" under its bar and "Marcar los N restantes" to a
text link at the foot. `PaymentRowItem` is shared, so the Expenses tab's
"Una vez" rows changed the same way (owner chose that, option A). Pure logic in
`src/lib/payment-detail.ts` (unit tested). Deviations from the mockup: groups
stay their own card under the loose-rows card rather than inside the same block;
the section's count caption counts entries, as the old text did. No data-model,
rules or index changes. Checked on the web build with a temporary preview page
(row list + sheet) with Firebase blocked; not with real data, nor on iOS/Android.

## Due date instead of countdown (2026-10-05)

**Due date instead of countdown (2026-10-05)** on branch `feat/due-date-text`: a
pending row that is not yet due now reads "Due: 01-jan-26" / "Vence: 01-ene-26"
(`formatDueDate`) instead of "In N days", so a bill can be weighed against payday.
Overdue and "due today" wording is unchanged; the detail sheet drops its
redundant status line for upcoming rows.

## Panel row alignment (2026-10-05)

**Panel row alignment (2026-10-05)** on branch `feat/panel-row-alignment` (off
`develop` after #67). In `PaymentRowItem` the name and the amount are now the
first row of a two-row, two-column grid, both pinned to the top so they line up
even when the name wraps or the amount has a converted line under it; the
due-status line is the second row and spans the full width. Checked on the web
build with a temporary preview page; not on a device.

## Title + amount alignment everywhere (2026-10-05)

**Title + amount alignment everywhere (2026-10-05)** on branch
`feat/title-amount-alignment` (off `develop` after #68). The two-row grid the
Panel rows got in #68 — name and amount on the first row, both pinned to the
top, the secondary lines under them spanning the full width — now also applies
to the Panel group card, the Expenses tab's group header and "Recurrentes" rows,
both Ingresos rows (recurring and one-time, whose "received" switch moves to the
second row) and the Historial row. Not touched: the Budget tab's category cards
and movement rows. Checked on the web build with a temporary preview page; not
on a device.

## Tech-debt pass: history split and Panel row actions (2026-12-05)

On branch `claude/project-thread-yadwvg`, from the architecture review
(owner-approved). Two changes, no data-model, rules or index change:

- **`CLAUDE.md` slimmed from 1,841 to 588 lines.** Every stage summary and
  "Current stage" log entry moved verbatim into this file, reordered oldest
  first. `CLAUDE.md` keeps the rules for new work, Known Issues and a
  one-paragraph Current stage. Code comments that pointed at the moved notes
  now point here.
- **Panel expense/income dispatch in one place.** `src/store/payment-row-actions.ts`
  (`setRowPaid`, `setRowSkipped`, `settleRow`, `saveRowEdit`, `archiveRow`,
  `unarchiveRow`, `trashRow`, `restoreRow`) replaces the six `if expense …
  else income` wrappers in `(tabs)/index.tsx` and the three in
  `use-payment-flow.tsx`. Each returns the store call's result unchanged, so
  error handling at the call sites is exactly as before (several Panel writes
  still have no `.catch`; centralizing that is a separate item from the
  review). Skip/unskip now pass an explicit `true`/`false` instead of
  `!row.skipped`, which gave the same value given when each action is offered.
  Unit-tested (16 tests: each action reaches only its own direction's store).

Verified: `npx tsc --noEmit` shows only the pre-existing `@/global.css`
error; `npm run lint` clean; `npm test` 60/60 suites, 662/662 tests;
`npx expo export --platform web` builds. Not clicked through in a browser or
on a device.
