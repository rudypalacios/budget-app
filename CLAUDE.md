@AGENTS.md

# Project: Personal Budget App (React Native + Web)

## What this is
A personal budget management app, rebuilt from a single-file HTML/JS proof of concept
into a production React Native (Expo) app targeting iOS, Android, and Web from one
codebase. Full requirements live in `docs/SRS-presupuesto-app.md` — always check it
before implementing a feature, and treat it as the source of truth over anything
assumed here.

## Tech stack (locked decisions — do not change without asking)
- **Framework:** Expo (React Native), managed workflow
- **Web:** react-native-web, same codebase as mobile (see SRS NFR-5 for the one
  condition under which we'd reconsider this)
- **Backend/DB:** Firebase — Firestore for data, with offline persistence enabled as
  the local cache (no separate local DB). **SDK is platform-split** (Stage 3
  decision): `@react-native-firebase/firestore` on iOS/Android (full native
  persistent offline cache, survives app restart) + `firebase` JS SDK on web
  (IndexedDB persistent cache). The JS-SDK-only path was rejected because
  Firestore's persistent local cache doesn't support React Native — only an
  in-memory cache, which risks losing offline-entered data if the app is
  killed before reconnecting. This means **native dev requires a custom dev
  client, not Expo Go** — `expo prebuild` + `expo run:ios`/`expo run:android`
  (or EAS Build). `npm run web` still works standalone. Firestore access is
  behind a shared interface in `src/lib/firebase/` (`firestore.ts` native,
  `firestore.web.ts` web) — feature/store code should never import either
  SDK directly.
- **Auth:** Firebase Authentication — email/password (Stage 9a), Google
  (Stage 9b), Facebook (Stage 9c, not yet built). Google sign-in uses
  `@react-native-google-signin/google-signin` on native (the standard native
  sign-in sheet, matching the `@react-native-firebase/auth` pattern already
  used elsewhere) + `firebase/auth`'s `linkWithPopup`/`signInWithPopup` on
  web — same platform-split pattern as Firestore and the date picker. Needs
  a dev-client rebuild after this dependency was added (config plugin
  auto-registered in `app.json` by `expo install`). Requires a Google OAuth
  client registered in the Firebase Console (Authentication → Sign-in
  method → Google) plus an Android SHA-1 fingerprint added there — see
  `src/lib/firebase/auth.ts`'s `signInWithGoogle` for the account-joining
  implementation.
- **State management:** Zustand
- **Charts:** react-native-svg (Stage 5 decision) — the History chart (FR-7) is
  drawn manually with `Svg`/`Path`/`Line`/`Text` primitives, styled directly
  from theme tokens (`chartIncome`/`chartExpense` are chart-only tokens, see
  `theme.ts`). Since the Historial redesign it's an income/expense bar chart
  with a budget mark per month and a suggested-budget line
  (`src/features/history/income-expense-chart.tsx`, per the
  `historial-v3-grafica` mockup), replacing the Stage 5 `line-chart.tsx`,
  which only ever drew sample data.
  Victory Native was passed over to avoid a heavier dependency with less
  direct control over styling and less certain react-native-web support.
- **Language:** TypeScript, strict mode
- **i18n:** structured translation files, Spanish + English at launch, extensible
- **Currency:** never hardcoded — always driven by user's default currency setting
  and per-record currency/exchange-rate fields (see SRS 6.7)
- **Category icons:** `@tabler/icons-react-native` (Ajustes redesign fase 2b,
  owner decision D-AJU-8) — the Tabler icon set from the ajustes-v2 prototype,
  drawn through the existing `react-native-svg`. Always import per icon
  (`@tabler/icons-react-native/IconHome`), never from the package root: Metro
  doesn't tree-shake, so a root import bundles all ~5,000 icons. The package's
  own per-icon type paths are broken, hence `src/types/tabler-icons.d.ts` and
  an `import/no-unresolved` exception in `eslint.config.js`. The 30 allowed
  keys live in `src/constants/category-icons.ts` (stored in `Category.icon`);
  `src/components/category-icon.tsx` maps them to components.
- **Date picker:** `@react-native-community/datetimepicker` (Stage 9a.1 decision) on
  iOS/Android — it does not support react-native-web, so web uses the browser's
  native `<input type="date">` instead. Both are behind a shared
  `src/components/ui/date-picker.tsx` (native) / `date-picker.web.tsx` (web)
  component, same platform-split pattern as Firestore — feature code should
  render `<DatePicker>` and never import the underlying library/DOM element
  directly. Needs a dev-client rebuild after this dependency was added (config
  plugin auto-registered in `app.json` by `expo install`).

## Folder structure conventions
Propose a structure before scaffolding if one doesn't exist yet, but default to
feature-based organization (not type-based) once the app has more than a couple of
screens, e.g.:

```
/app or /src
  /features
    /expenses
    /income
    /budget
    /history
    /auth
    /settings
  /components       (shared, generic UI components only)
  /lib              (firebase config, firestore converters, helpers)
  /store            (zustand stores)
  /localization
  /theme
```

Keep business logic (calculations, Firestore read/write, sync logic) out of components —
components should be presentation-focused, logic should live in hooks/store/lib so it's
testable and shared cleanly between native and web.

## Working process — read this before starting any task
- **One stage at a time.** Work is scoped to the numbered stages in
  `docs/SRS-presupuesto-app.md` section 11 (Build Stages). Don't implement ahead of
  the current stage even if it seems convenient — flag it instead and ask.
- **Plan before code for anything non-trivial.** Propose an implementation plan/diff
  outline first for review, especially for anything touching data model, Firestore
  schema, or security rules. Straightforward, well-specified tasks (e.g. "add this
  field to this form") can go straight to implementation.
- **Ask before:**
  - Adding a new dependency/package
  - Changing anything in the tech stack table above
  - Touching Firestore security rules
  - Changing the data model/schema once real data exists
  - Any decision the SRS doesn't clearly answer
- **Don't ask before:** routine scaffolding, boilerplate CRUD screens, standard
  refactors within an already-agreed structure, writing tests.

## Stage Closeout Checklist
Every stage's completion report must proactively confirm the following,
without being asked — not just narrate what was built:

1. **tsc/lint/tests results stated explicitly**, not implied (e.g. "`tsc
   --noEmit`: clean", "`npm run lint`: clean", "`npm test`: 19/19 passed" —
   not "everything checks out").
2. **Any deviation from the originally-approved plan, listed explicitly**,
   even if it seems minor — additions, drops, or changes in approach, not
   just what was ultimately built.
3. **All work merged to `develop` with a clean tree confirmed** (branch name
   + commit hash) — not left sitting on an unmerged branch presented as done.
4. **Any new external config** (Firestore indexes, security rules, API keys,
   service setup) **confirmed committed/deployable via a checked-in file**,
   not just "done" in a console somewhere.
5. **Known Issues updated** to reflect anything newly discovered or newly
   resolved this stage.

## Code style
- **Priority order when these trade off against each other: readability and
  maintainability > simplicity > cleverness/performance.** Optimize for
  someone unfamiliar with this codebase understanding it in 3 years, not for
  the fewest lines or the most elegant abstraction. If a simpler, slightly
  more verbose version is easier to follow than a clever one-liner, prefer
  the verbose one.
- Follow DRY, but don't force it — a little duplication is better than a
  premature or wrong abstraction. Don't extract a shared helper until the
  same logic actually appears 3+ times.
- Follow KISS — solve the problem actually in front of you, not the general
  case you can imagine needing later. No speculative flexibility, config
  options, or abstraction layers for requirements that don't exist yet.
- TypeScript strict mode, no `any` unless truly unavoidable (comment why if used)
- Functional components, hooks — no class components
- Prefer small, focused components and hooks over large files
- Comment *why*, not *what*, for anything non-obvious (e.g. why an exchange rate is
  stored at entry time rather than computed live — see SRS FR-16)

## Data integrity reminders (from SRS — easy to accidentally violate)
- Deleting a record never hard-deletes immediately — see SRS FR-4a/b/c (Archive → Trash
  → permanent purge with confirmation)
- Deleting/archiving/trashing a recurring definition must not delete its historical
  payment records (FR-4d), and must stop future regeneration (FR-4e)
- Exchange rates are stored per-record at time of entry, never recalculated
  retroactively (FR-16)
- Rolling budget average window is fixed at 6 months (FR-6a) — not user-configurable
- Income now mirrors expenses' paid/unpaid model (FR-5c) — `date` is the
  expected/due date, `paidDate` is when it was actually received; don't conflate
  the two (see `docs/data-model.md` §6)

## Testing strategy
Don't defer testing wholesale — split by volatility, not by "do it all at the end":

- **Write unit tests as you build**, alongside any pure business-logic function —
  these are cheap, stable, and don't churn when the UI changes later:
  - Rolling 6-month average / budget recommendation calc (FR-6a-6d)
  - Currency conversion and exchange-rate handling (FR-14-18)
  - Recurring date regeneration logic — monthly/biweekly/weekly (FR-2, FR-5b)
  - Archive/Trash state transitions — must not delete history, must stop
    regeneration (FR-4a-4e)
- **Test Firestore security rules early**, using the Firebase emulator — a rules
  bug is a security hole, not just an inconvenience, and is unreliable to verify
  by hand.
- **Defer component/UI tests and E2E tests** until the corresponding screens have
  stabilized — these churn heavily during active design/layout iteration, so writing
  them early wastes effort re-writing them as things change.

## Deploying Firestore rules and indexes
Handled by `.github/workflows/deploy-firestore.yml`, the same way a migration
runs before the app it supports: **never deploy by hand** from a laptop.
- Runs on push to `develop` when `firestore.rules`, `firestore.indexes.json` or
  `firebase.json` change, or manually (Actions → Run workflow).
- Two chained jobs: **validate** (`npm run test:rules` on the emulator, then
  `firebase deploy --dry-run` against the project) and, only if that passed,
  **deploy**. Indexes missing from the file are never deleted (no `--force`).
- Needs a `FIREBASE_SERVICE_ACCOUNT` secret (service-account JSON) in the
  GitHub environment `production`. Minimum roles: Firebase Rules Admin, Cloud
  Datastore Index Admin, Service Usage Consumer. If a run fails with a 403,
  the log names the missing permission.
- A rules change that the app depends on must reach `develop` (and finish
  deploying) before the app code that needs it is released.

## Manual Verification Procedures
Steps that can't be automated in CI (real device, real app-kill) but need to
stay repeatable rather than re-derived from memory each time.

### Offline persistence survives an app kill (Stage 7/14)
Confirms NFR-1/FR-10/FR-11 hold under the specific failure mode the
platform-split SDK decision (see Tech stack, `@react-native-firebase/firestore`
vs. the web `firebase` JS SDK) exists to guard against: losing offline-entered
data if the app is killed before reconnecting.

Run on **both** native (dev client — `expo run:ios`/`expo run:android`, not
Expo Go) and web, since they use genuinely different persistent-cache
mechanisms:

1. Launch the app online, let it fully sync (indicator shows "Synced").
2. Turn off connectivity — airplane mode (native) or dev-tools "Offline"
   network throttling / disconnect Wi-Fi (web).
3. While offline, create or edit at least 2-3 records across different
   collections (e.g. add an expense, mark an income paid, edit a category).
   Confirm the sync-status indicator shows "Pending"/"Offline" and the data
   appears immediately in the UI (local-first read).
4. **Force-kill the app** — swipe away from the app switcher (native) or
   fully close the tab/browser process, not just navigate away (web).
5. Relaunch/reopen while still offline. Confirm every change from step 3 is
   still present — this is the step that actually exercises persistent vs.
   in-memory cache; if data from step 3 is missing here, offline durability
   is broken.
6. Restore connectivity. Confirm the indicator returns to "Synced" and the
   changes are now visible from a second, already-synced client (or the
   Firebase console) — proving they actually flushed, not just survived
   locally.

_Note: while testing this on web, you'll likely see a red "Could not reach
Cloud Firestore backend... operating in offline mode" toast — that's Expo's
dev-only LogBox overlay surfacing the Firestore SDK's own benign offline
log via `console.error`; it's expected, doesn't appear in production
builds, and isn't itself a failure._

## Web routes on Vercel (requirement for every new screen)
The web build is a static export (`app.json` → `web.output: "static"`): one
HTML file per screen, deployed to Vercel with `vercel.json`. Two settings
there keep refresh and direct links working on **every** URL, not just `/`:
- `"cleanUrls": true` — serves `settings.html` for `/settings`, etc.
- a catch-all rewrite (`/(.*)` → `/`) — Vercel checks real files first, so
  it only applies to URLs without their own file: routes with an id
  (`/categories/<id>/edit`, …) and unknown paths. They get the app shell
  and the client router renders the right screen (or "not found"). React
  logs one recoverable hydration warning (#418) in the console for those,
  since the shell's HTML is the Dashboard's; it's harmless. Per-route
  rewrites to the `[id]` template files were tried and 404'd on Vercel.

**When adding, renaming or removing any screen under `src/app`:** add it to
`WEB_ROUTES` in `src/test/web-routes.test.ts` (the test fails until you
do — that's the reminder), and open the new URL directly / refresh it on
the branch's Vercel preview before calling it done. Never remove
`cleanUrls` or the catch-all rewrite; the same test checks both.

## Navigation (requirement for every screen)
**No screen may rely on "go back" alone.** This is a React Native app that also
runs on web, and on web anyone can reload a screen or open its URL directly —
which empties the navigation history, so a bare `router.back()` silently does
nothing and strands the user (found when "Discard" on the income form looked
dead).

- Every screen has a **named route it belongs to** (the new-income form →
  `/income`, a Settings sub-screen → `/settings`, quick expense → `/`).
- Leave a screen only through `goBack(fallbackHref)` in `src/lib/navigation.ts`:
  it goes back when there is history and otherwise replaces to `fallbackHref`.
  The fallback is **required** (no default), so each call site must pick one.
- This covers every way out: Cancel, Discard, Back, and the return after Save.
- `router.back()`, `router.dismiss()` and `router.dismissAll()` are banned by
  ESLint everywhere except `navigation.ts`; `npm run lint` fails on them.
- When adding a screen, decide its fallback route up front, same as its entry
  in `WEB_ROUTES` (see above).
- Not covered: the OS/browser's own back gesture or button, and the native
  swipe-down on modals — those are the platform's and still dismiss normally.

## Git conventions
- One branch per SRS stage (or sub-task within a large stage)
- Commit messages reference the stage/FR number where relevant, e.g.
  `feat: implement archive/trash flow (Stage 11, FR-4a-4c)`
- No direct commits to `main` — even solo, work through branches so stages can be
  reviewed/reverted independently
- **Never merge a stage/task branch into `develop` automatically, even after
  tsc/lint/tests all pass.** Work stops at "committed to the stage branch,
  verified, ready for review" — merging into `develop` (and pushing that
  merge) is the user's call to make, every stage, no exceptions. Don't
  delete the source branch either. State the branch name + commit hash in
  the completion report and stop there.

## Known Issues
_(Gaps and deferred items that don't already have a home in the SRS §11 roadmap —
tracked here instead of only living in chat history. Remove an entry once it's
actually resolved.)_

- **Unexplained dual-currency miscalculation spotted on one historical
  record, not yet root-caused** (Stage 11 redesign review) — a Payments
  dashboard row showed `-€ 25,12 (Q 14.00)`, but the real EUR→GTQ rate at
  the time (~8.78) implies that conversion should read closer to
  `Q 220.55`. Traced the arithmetic in `formatCurrencyWithConversion`
  (`src/lib/format-currency.ts`) and `amountInDefaultCurrency` computation
  (`addExpense`/`setExpenseInstanceAt` in `src/store/expenses.ts`) and
  found no bug in either — both correctly multiply `amount *
  exchangeRateToDefault` using a rate captured via the (now-removed)
  inline per-transaction fetch/entry flow that existed before this
  stage's redesign. Most likely explanation: a manually-typed rate entered
  in the wrong direction/magnitude in that old inline UI, which the
  redesign's Settings-based, rate-visible-before-use flow should prevent
  going forward — but this wasn't confirmed, since the user explicitly
  asked not to investigate further this stage ("it could be that it
  wasn't saved properly, I'll review it later"). If it recurs under the
  new flow, that would point at a real remaining bug rather than a
  one-off bad manual entry.
- **Anonymous-to-existing-account linking is silent, no merge confirmation**
  (found during Stage 9b closeout, auditing `LoginScenarios.txt`) — when an
  anonymous session with local data tries to link a credential (email,
  Google, and Facebook once built) that already belongs to a **separate,
  pre-existing real account**, `signInWithGoogle`'s
  `auth/credential-already-in-use` fallback (`src/lib/firebase/auth.ts:93-96`,
  `auth.web.ts:92-97`) silently signs into that existing account with zero
  warning, abandoning the anonymous session's local data. The correct fix —
  a session-level "keep your data or start fresh?" prompt, with a real
  category-matching/id-remapping/idempotent-copy merge engine behind
  "keep your data" — is a data-migration problem, not a login-flow tweak,
  and is designed in full in `docs/auth-scenarios.md` §2 as a future
  **Account Data Merge** stage, scheduled once the app is more developed.
  This does *not* apply to the already-correct, unrelated flow where an
  **already-registered** account links a second provider via a
  password-confirmation prompt (`login.tsx:90-100`) — that flow is
  confirmed correct and unaffected.
- **No client-side password-strength validation on sign-up** (Stage 9b
  closeout) — `src/features/auth/use-auth-form.ts:36` only checks that a
  password was typed at all, relying entirely on Firebase's server-side
  `auth/weak-password` rejection. The user-facing message for that code
  (`src/lib/firebase/auth-errors.ts:7-8`, "Password must be at least 6
  characters") is a static assumption baked into the mapping, not derived
  from Firebase Console's actual configured policy, so it could drift if
  that policy ever changes.
- **No "sign in with Google instead" prompt when email/password sign-up
  conflicts with an existing Google-linked account** (Stage 9b closeout) —
  `signUpWithEmail` correctly throws `auth/email-already-in-use` and
  prevents a duplicate account, but the message shown
  (`auth-errors.ts:3-4`, "An account with this email already exists.") is
  generic rather than pointing the user at the provider they actually used.
  Contrast with the equivalent Google-sign-up-conflicts-with-email case,
  which already has a full password-confirmation linking flow
  (`login.tsx:90-100`) — this is the asymmetric, less-built direction of
  the same conflict.
- **Auth-bootstrap failure has no visible/distinct error state** (Stage 9b
  closeout) — `bootstrapSession`'s `status: 'error'` (`src/store/session.ts:42-44`)
  is only ever consumed by `useSyncStatus()` (`src/hooks/use-sync-status.ts:20,28`),
  which treats it identically to `'pending'`. If `ensureSignedIn()` ever
  fails (e.g. anonymous auth disabled server-side, or no network at all on
  first launch), the app would sit in a perpetual "pending" sync state with
  no uid and no explanation to the user.
- **No proactive offline check before an auth attempt** (Stage 9b
  closeout) — sign-in/sign-up/Google sign-in all rely on Firebase's own
  `auth/network-request-failed` rejection after the fact
  (`auth-errors.ts:19-20`) rather than checking `useNetworkStatus()`
  beforehand and short-circuiting with an immediate, clear message.
- **No token-expiry/re-authentication handling anywhere** (Stage 9b
  closeout) — no `reauthenticateWith*` call exists in the codebase. Moot
  today since no sensitive action (e.g. account deletion, which is
  explicitly out of scope per SRS §10) currently requires a freshly
  re-verified session; revisit if/when one is ever built.
- **Amount-field parsing still normalizes comma/period universally, not
  per-locale — a deliberate safety trade-off, not an oversight** (Stage
  9a.1, revisited at Stage 10 closeout) — `src/lib/currency-input.ts`'s
  `parseAmountInput` still treats a typed comma as an alternate decimal
  separator and converts it to a period before `Number()` parsing, exactly
  as before. Stage 10 added a real driving field (`UserSettings.language`,
  since this app has no separate region field — only `es`/`en`) and
  considered branching this function on it, but rejected the obvious
  approach (stripping "." as a thousands separator under `es`) because it
  would silently misparse a plainly-typed decimal like "12.34" as "1234" — a
  100x amount error — for any `es` user who simply uses a period, which
  `sanitizeAmountInput` already allows. True locale-aware grouping needs a
  real input mask constraining what can be typed, not a one-line parse
  change; revisit only as that dedicated feature. `formatCurrency`
  (`src/lib/format-currency.ts`) **is** now locale-aware for *output* only
  (which carries no such ambiguity, since the numeric value is already
  known) — but driven by the **currency being displayed**, not the app's UI
  language: each entry in `SUPPORTED_CURRENCIES`
  (`src/constants/currencies.ts`) carries its own fixed `formatLocale`
  (USD/GTQ → `'en'`-style comma-grouping/period-decimal; EUR → `'es'`-style
  period-grouping/comma-decimal), so a $ amount always reads "$1,234.56" and
  a € amount always reads "€1.234,56" regardless of whether the viewer has
  the app set to Spanish or English — found live (colleague feedback) that
  driving this off `i18n.language` instead made *every* currency flip to
  comma-decimal together whenever the UI was in Spanish, which is wrong: a
  currency's grouping convention isn't a property of the viewer's language.
  `i18n.language` is now only a fallback for a currency outside
  `SUPPORTED_CURRENCIES`, which has no known convention to anchor to.
- **`reminders` persists but stays functionally inert** (Stage 10; narrowed
  by the Ajustes redesign) — Settings writes every `reminders` field the
  moment it changes (`enabled`, `leadDays`, and `timeOfDay`, added by the
  redesign, D-AJU-5), but nothing in the app reads them yet: no
  reminder-scheduling engine exists (Stage 14). A user changing them sees a
  value that saves successfully with no visible effect. `trashRetentionDays`
  is **not** inert: `trashX()` uses it to compute `purgeAt` — but the purge
  itself only happens once the TTL policy is enabled (see the TTL entry
  below).
- **No account recovery beyond "Forgot password"** (noted during the Ajustes
  redesign) — the login screen's password-reset email
  (`requestPasswordReset`, `src/store/session.ts`) is the only recovery path.
  Missing: (a) an **anonymous** account can't be recovered at all — its data
  lives only under that device's anonymous uid, so losing or resetting the
  device loses it (linking a real credential is the only safeguard); (b) a
  signed-in user can't change their email or password from Settings. Needs
  its own stage.
- **Totals mix currencies after a default-currency change** (noted during the
  Ajustes redesign) — changing `defaultCurrency` correctly leaves every
  existing record untouched (RN-AJU-8), but each record's
  `amountInDefaultCurrency` was computed against the default at the time it
  was entered, so after a switch the Budget tab's sums add old-default and
  new-default amounts together. Likewise `Category.monthlyBudget` is a plain
  number with no currency of its own, so after a switch it reads in the new
  currency. Only matters if the default is changed with data already
  entered; not addressed yet.
- **Web add/edit modal renders as full-page navigation, not a dialog overlay**
  — `presentation: 'modal'` (Stage 5) gives native a real slide-up/swipe-to-dismiss
  modal, but on web, `expo-router`'s Stack navigation replaces the page outright
  rather than layering a dialog over the previous screen (confirmed via DOM
  inspection — no `role="dialog"`/`aria-modal`, and the previous route isn't kept
  mounted underneath). Affects `expenses/new`, `expenses/[id]/edit`, `income/new`,
  `income/[id]/edit`, `categories/new`, `categories/[id]/edit`. **Likely
  symptom (Stage 8 browser testing):** opening a `Select`/`OverflowMenu`
  dropdown (both built on `FloatingPanel`, itself a `Modal`) on one of these
  full-page-navigation screens, then immediately submitting and opening a
  *second* one right after, occasionally leaves a stale full-screen
  `FloatingPanel` backdrop (`aria-label="Close menu"`) intercepting clicks
  on the new page — consistent with the previous route's `Modal` not
  tearing down cleanly across the non-overlay page transition. Not
  reliably reproduced by hand (only hit via fast scripted clicks), so
  filed here rather than as its own entry; worth a look whenever the
  overlay-modal primitive above gets built.
- **`eslint-plugin-react-native-a11y` not installed** (Stage 4) — its peer range
  caps at ESLint 8, conflicts with this project's ESLint 9 flat config.
  Accessibility props (`accessibilityRole`/`Label`/`State`) are applied by hand
  across `src/components/ui/*`, not lint-enforced.
- **"Left to pay" means different things on Budget vs. Dashboard — on
  purpose** (Presupuesto redesign spec §4): the Budget tab counts only bills
  due *this month* (it answers "am I within this month's budget"), while the
  Dashboard counts everything unpaid, including overdue bills from earlier
  months. The Budget tab's ⓘ sheet explains it. Don't unify them.
- **Statement remainder — open follow-ups** (Gastos redesign; paying a group
  and reading `fixedAmount` landed with the Panel's fase 3a, its budget
  recommendation with `feat/remainder-recommendation`) — the remainder's
  amount is derived from its group's other members, shown on the Expenses tab
  (`≈`, group total marked as an estimate) and written to each month's
  instance. Still open: (a) `syncOpenRemainderInstances` works
  from the members' *templates*, not from this month's instances, so a member
  edited without "also apply to this month" can leave the remainder's
  instance computed against its new template amount; (b) moving a Panel row
  into a group that has a remainder (the "Grupo…" picker) doesn't recompute
  that remainder's amount for this month.
- **Paying a foreign-currency one-time expense from the Expenses tab keeps the
  rate it was entered with** — only the Panel asks what was really charged
  (Panel fase 3a); the "Una vez" rows on the Expenses tab still pay with a
  single tap. Aligning them would mean the same sheet there.
- **`ActionSheet` (`src/components/ui/action-sheet.tsx`, Presupuesto redesign
  fase 2) verified on web only** — the user currently only has web access
  (Vercel preview). Unverified on iOS/Android: the `KeyboardAvoidingView`
  behavior (`padding` on iOS, `height` on Android — Android inside a `Modal`
  is the likeliest to need adjusting), the hardware back button closing it
  via `onRequestClose`, the bottom safe-area inset, and screen-reader focus
  entering the sheet (`accessibilityViewIsModal` is iOS-only). Web
  close-on-Escape, `role="dialog"`/`aria-modal`, focus trap and
  focus-return-to-trigger all come from react-native-web's own `Modal`.
- **Native bottom-tab-bar inset (`BottomTabInset` in theme.ts) unverified
  on-device** — added defensively so screen content doesn't render under the
  native tab bar on iOS/Android, but only the web top-bar inset (`TopBarInset`)
  fix has actually been screenshot-verified; native hasn't been checked on a
  simulator/device yet.
- **No "discard changes?" confirmation on form Cancel** (Expense/Income/Category
  forms) — deliberately deferred, not an oversight. `react-native-web`'s
  `Alert.alert()` is a literal no-op (`static alert() {}` —
  `node_modules/react-native-web/src/exports/Alert/index.js`), so a naive
  `Alert.alert()`-based confirm would silently discard unconditionally on web
  while showing a real dialog on native — inconsistent cross-platform behavior,
  worse than no confirmation at all. Needs a real custom confirm-dialog
  component to do properly, which is the same missing primitive as the web
  modal-overlay gap above — worth solving both together rather than building a
  one-off. **That primitive now exists** (`src/components/ui/dialog.tsx`'s
  `Dialog`, built for the Payments Dashboard's confirm-amount-on-mark-paid
  modal — post-Stage-13 review) — this entry stays open since
  discard-changes-on-Cancel itself still isn't built, but a future pass can
  compose it on top of `Dialog` instead of inventing the primitive from
  scratch. **Partially resolved (Ajustes redesign, fase 2a):** the category
  form now asks via `DiscardChangesSheet`
  (`src/components/ui/discard-changes-sheet.tsx`, built on `ActionSheet`)
  when Cancel is tapped with unsaved changes; the Income forms (Ingresos
  redesign) and the Expense/recurring-expense forms (Gastos redesign, fase 5,
  `useDiscardGuard`) do the same. Still open: on every form the native
  swipe-down or hardware back (and browser back on web) still dismiss
  without asking.
- **Anonymous auth is per-device/per-browser-profile, no cross-device sync
  yet** (Stage 6) — `bootstrapSession` signs in anonymously with no linked
  credential, so each device/browser profile gets its own separate uid and
  therefore its own separate data; there is no shared account across devices
  until Stage 9 links a real credential (email/Google/Facebook) via
  `linkWithCredential`, at which point that one anonymous account's data
  carries over intact. Until then, FR-12 ("same account accessible from
  mobile and web") does not hold — data entered on one device/browser is
  invisible on any other. **Stage 9a is merged** (email/password half);
  **Stage 9b (Google) is built on its stage branch**, pending merge to
  `develop`. Facebook remains Stage 9c, blocked on Facebook Developer
  console setup.
- **⚠ PENDING OWNER ACTION — Firestore TTL policy on `purgeAt` not enabled
  yet** (Stage 12; still open after Stage 17 and the Ajustes redesign — the
  owner has explicitly asked to keep this entry until they do it) —
  `trashX()` sets a real `purgeAt` on every record it trashes, but the TTL
  policy that actually deletes a document once that timestamp passes has
  never been enabled on the live `lighthouse-budget-app` project. Until it
  is, trashed records pile up forever, and the Trash screen's "deleted for
  good after N days" copy (D-AJU-12) isn't true yet; the manual "Delete
  permanently" works either way (it's a direct `deleteDoc()`). This is a
  manual console action for the owner (no `gcloud`/`firebase` CLI in the dev
  environment, and it's a production change): Google Cloud Console →
  project `lighthouse-budget-app` → Firestore → **Time-to-live (TTL)** →
  **Create policy**, collection group + timestamp field `purgeAt`, once for
  each of `expenses`, `incomes`, `recurringExpenses`, `recurringIncomes` and
  `recurringGroups` (a collection-group policy covers every `users/{uid}/…`
  subcollection). CLI equivalent, per collection group:
  `gcloud firestore fields ttls update purgeAt --collection-group=expenses
  --enable-ttl --project=lighthouse-budget-app`. Also listed in
  `docs/data-model.md` §13's deployment checklist. Remove this entry only
  once the owner confirms all five policies show as active.
- **Swipe-to-navigate between tabs — raised in round-4 feedback, deliberately
  not built, follow up as its own stage/spike** — native tab navigation
  (`app-tabs.tsx`) uses `expo-router/unstable-native-tabs` (`NativeTabs`),
  which renders the actual OS tab bar controller (UITabBarController on iOS,
  native `BottomNavigationView` on Android), not a JS view. That has two
  consequences worth remembering before picking this up: (1) bottom tab bars
  are tap-only by platform convention on both iOS and Android — swipe-between-
  screens is the top-tabs/carousel pattern, not bottom nav, so this is a
  deliberate UX departure, not just a missing feature; (2) each tab's content
  lives in a separate native-controller-managed view hierarchy, not a shared
  pageable surface, so there's no existing "slide the content with your
  finger" surface to attach to. Two ways forward, neither trivial: (a) attach
  a swipe gesture to each screen's content (`react-native-gesture-handler`/
  `react-native-reanimated` are already dependencies, no new one needed) that
  calls `router.navigate` to the adjacent tab on release — cheap, but reads as
  a jump-cut tab switch, not a finger-follows-content slide; (b) replace
  `NativeTabs` on native with a pager-backed layout (e.g.
  `react-native-pager-view`) driving a custom bottom tab bar UI — gives a real
  sliding feel but is a new dependency (ask first, per the tech-stack table)
  and reverses the just-adopted genuine-native-tab-bar choice. Web explicitly
  doesn't need this — the user confirmed swipe only matters on mobile.
- **Recurring-groups UI doesn't extend to Income or History**
  (Stage 18 redo; narrowed by the `fix/expenses-tab-grouping` follow-up,
  which added full grouping to both Expenses tab sections) — the
  "Grupo…" row action and grouped-header display now exist on the
  Payments Dashboard and both Expenses tab sections ("Una vez" and
  "Recurrentes"). Income stays out of grouping entirely, by explicit user
  decision ("normalmente no se agrupan, si se necesita, lo evaluamos"),
  and History still has no grouped view. A grouped expense
  created/edited from History is still fully correct (same document,
  same `recurringGroupId` field), it just isn't shown grouped there.
- **History chart's per-month budget mark is today's budget, not that
  month's** (Historial redesign) — `Category.monthlyBudget` is overwritten
  on every change and keeps no history, so `buildHistoryChart`
  (`src/lib/history-chart.ts`) gives every month the current total and the
  chart's info sheet says so. That skews the "spent vs. budgeted" figures
  for past months whenever a budget changed since. Agreed fix, as its own
  branch (it's a data-model change — needs approval before building):
  record each category's budget changes with the month they take effect
  from, and compute each month's budget on the fly from that log. Months
  before the log exists stay approximate. The estimated part (categories
  without a budget, see `computeEffectiveBudget`) is recomputed from
  today's history too, so it shares the same limitation. Separately, the
  suggested budget
  (Tukey IQR) only flags an outlier month clearly once there are ~6 months
  of data; with fewer, a one-off spike can still pull it up.

## Current stage
_(One short paragraph: where the work is now. The full record of what was
built, why, and how it was verified lives in `docs/history.md`, oldest
first.)_

SRS stages 1–13 and 17–19 are merged into `develop`, plus the page-by-page
redesigns (Presupuesto, Ajustes, Historial, Ingresos, Gastos, Panel), each
with its spec and prototype under `.claude/design/`. Latest merged work: due
date instead of countdown on Panel rows (#71). Not started: Stage 14
(reminders). Partial: Stage 15 (manual offline procedure above exists, not run
on native) and Stage 16 (web deploys to Vercel; no EAS/native builds). 9c
(Facebook) is blocked on Facebook Developer console setup. No PWA work is
planned yet (no manifest or service worker).

**When finishing a stage, phase or fix branch:** append its entry at the end
of `docs/history.md` (date, branch, what changed, deviations, what was and
wasn't verified) and update this paragraph. Don't add history here.
