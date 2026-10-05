# Firestore Data Model

**Status:** Approved — Stage 1 deliverable (see `docs/SRS-presupuesto-app.md` §11)
**Version:** 1.14
**Date:** 2026-09-08

This document is the source of truth for the Firestore schema. It formalizes the collections, document shapes, and design decisions needed to satisfy the functional requirements in `docs/SRS-presupuesto-app.md` §6 (FR-1 through FR-20). TypeScript types (`src/types/firestore.ts`) and security rules (`firestore.rules`) are derived from this document, not the other way around — if they ever disagree, this document wins and the code should be updated to match.

---

## 1. Architectural decision: instances live in top-level collections, not subcollections

Recurring **definitions** (`recurringExpenses`, `recurringIncomes`) and their generated **occurrences** are modeled as two separate top-level collections under the user, linked by a `recurringExpenseId`/`recurringIncomeId` reference field — not as `recurringExpenses/{id}/instances/{instanceId}` subcollections.

Reasoning:

- FR-7/FR-8 (history chart + chronological month list) and FR-6 (budget vs. actual per category/period) need **all spendable records in a date range**, mixing recurring-generated instances and one-time entries together, sorted by date. A single top-level `expenses` collection (discriminated by a `kind` field) lets that run as one query with one composite index, and lets Firestore's offline cache persist one queryable local set — important for full offline support (FR-10, NFR-1) without stitching together multiple collections' caches or `collectionGroup` queries.
- It satisfies FR-4d/FR-4e structurally, for free: an instance snapshots its own `name`/`categoryId`/`budgetedAmount`/`currency`/`exchangeRateToDefault` at generation time. Archiving/trashing the parent *definition* only flips the definition's own state (governs future generation) — it can never cascade-affect instance documents, because they're independent documents in a different collection.
- Personal-scale data (dozens–low hundreds of records/year) doesn't need subcollection isolation for scaling reasons.

## 2. Collection map

All data is nested under `users/{uid}` so a single security rule (`request.auth.uid == uid`) covers the whole account (NFR-7), and each device's SDK can scope its offline listeners to the whole account.

```
users/{uid}                                    — profile + settings doc
users/{uid}/categories/{categoryId}
users/{uid}/recurringExpenses/{recurringExpenseId}
users/{uid}/recurringIncomes/{recurringIncomeId}
users/{uid}/expenses/{expenseId}               — one-time expenses + recurring expense instances
users/{uid}/incomes/{incomeId}                 — one-time income + recurring income instances
```

---

## 3. `users/{uid}` — profile + settings

| Field | Type | Notes |
|---|---|---|
| `defaultCurrency` | `string` (ISO 4217) | FR-14 |
| `language` | `'es' \| 'en'` | NFR-4 |
| `theme` | `'light' \| 'dark' \| 'system'` | NFR-3 |
| `trashRetentionDays` | `number` | default `30`; drives `purgeAt` on trashed docs (§8) |
| `reminders` | `{ enabled: boolean, leadDays: number, timeOfDay: string \| null }` | FR-19/20 global default |
| `createdAt` / `updatedAt` | `Timestamp` | |

Single doc, read via one listener at app start, cached for full offline access (FR-10).

**Side effect on write:** when `defaultCurrency` changes, every `recurringExpenses/{id}.budgetRecommendation.status` in the account must be set to `'stale'` in the same logical operation (batched write), since `rollingAverageAmount`/`suggestedBudgetedAmount` are cached in the old default currency (§7, resolved decision #4). Stage 11's redesign extends this same side effect to §3a below.

---

## 3a. `users/{uid}/currencies/{code}` (Stage 11 redesign)

One doc per currency the user has configured for use — **doc ID is the ISO 4217 currency code itself** (deterministic, like recurring-instance IDs in §6), so a given currency can only ever be added once and existence-checks/removal are a plain path lookup, no query needed.

| Field | Type | Notes |
|---|---|---|
| `exchangeRateToDefault` | `number` | rate FROM this currency TO `defaultCurrency` — same direction/semantics as the per-record field of the same name (§8) |
| `rateSource` | `'manual' \| 'fetched'` | provenance of the configured rate |
| `status` | `'ok' \| 'stale'` | `'stale'` set in bulk when `defaultCurrency` changes (same batched-write side effect as §3 above); a stale currency is excluded from every currency picker until refreshed |
| `createdAt` / `updatedAt` | `Timestamp` | |

**Not referenced by ID from any other document.** Every expense/income/recurring-definition record still snapshots its own `currency` + `exchangeRateToDefault` directly and immutably at write time, exactly as §8 describes — this collection only exists to drive *which currencies are offered* when creating/editing a record, and to hold the rate that gets copied into that record at that moment. Removing or staling an added currency here therefore never affects any already-written record or already-existing recurring definition using that currency — only what's offered going forward.

Rationale for moving rate entry here instead of inline on every transaction form (the original Stage 11 shape): most records are entered in the default currency, so asking for a currency + exchange rate on every single entry was disproportionate friction for something used rarely. Configuring a currency once here, then just picking from that short list on every transaction afterward, matches actual usage far better.

---

## 4. `users/{uid}/categories/{categoryId}`

| Field | Type | Notes |
|---|---|---|
| `name` | `string` | display name |
| `type` | `'expense' \| 'income' \| 'both'` | which pickers it appears in |
| `color` | `string \| null` | hex, for chart/UI accent |
| `icon` | `string \| null` | icon key |
| `order` | `number` | manual sort in dropdowns |
| `isSystemDefault` | `boolean` | seeded on account creation vs. user-created |
| `lifecycleState` | `'active' \| 'archived'` | Active/Archived only — **no Trash**. Categories are referenced by id from historical expense/income records; a purge path risks orphaning history. Archiving (hide from pickers, stay referenceable) is sufficient. |
| `monthlyBudget` | `number \| null` | in `defaultCurrency`, manually set (Stage 13, FR-6). Compared against actual spend — recurring instances **and** one-time expenses combined — on the Budget tab. The category-edit form pre-fills it with a suggestion (sum of that category's active `recurringExpenses` amounts, converted to `defaultCurrency`) when unset, but the value itself stays a plain editable number, not a live derivation — deliberately, since one-time spending isn't captured by that sum. |
| `isAdjustment` | `boolean` (optional) | marks the one hidden category, document id `balance-adjustment`, that holds balance adjustments (FR-22). Absent = `false`, so existing documents need no migration. It is created with `lifecycleState: 'archived'` on purpose: every picker and list that shows only active categories already leaves it out, and the Settings → Categories and Archive screens skip it explicitly, since the user didn't archive it. `type: 'both'`, `monthlyBudget: null`. |
| `createdAt` / `updatedAt` | `Timestamp` | |

### Balance adjustments (FR-22)

The Budget tab's *Overall balance* is every paid income minus every paid expense since the account began, with no known opening balance, so spending the user never recorded makes it drift from their real account. A balance adjustment re-anchors it: the user types the real balance and the difference is saved as an **ordinary one-time `expenses` document** (real below app) or **`incomes` document** (real above app), `paid: true`, dated now, in the default currency with `exchangeRateToDefault: 1`, in the `isAdjustment` category above. There is no new record type and no field on `expenses`/`incomes`; the category is the only marker. An adjustment corrects the accumulated **Overall balance** only: `computeBudgetSummary` leaves records of that category out of every monthly figure (received, paid, still to pay/receive) and keeps them in `overall`, which is the card's *Current balance* (so they also move the opening and projected balance, both built on it), because an adjustment usually stands for history the app never recorded, not for money that moved this month. Per-category budgets and suggestions ignore them because the category is archived. The "last adjustment" is the newest active record in that category. Editing changes the amount only (an expense can't become an income); deleting is the normal move to Trash, with Undo. No `firestore.rules` or index change.

**Indexed on:** `(type, lifecycleState, order)` — populating dropdowns.

---

## 5. Recurring definitions

### `users/{uid}/recurringExpenses/{id}`

| Field | Type | Notes |
|---|---|---|
| `name` | `string` | |
| `categoryId` | `string` | ref to `categories` |
| `amount` | `number` | current budgeted amount, in `currency` — a live, editable template value |
| `currency` | `string` (ISO 4217) | |
| `exchangeRateToDefault` | `number` | rate for the *current* budgeted amount; re-editable |
| `dueDay` | `number` (1–31) | see §9 for month-end clamping rule |
| `startDate` | `Timestamp` | first period this recurrence applies |
| `lifecycleState` | `'active' \| 'archived' \| 'trashed'` | controls future generation only (FR-4e) |
| `trashedFromState` | `'active' \| 'archived' \| null` | restore target (FR-4b) |
| `archivedAt` / `trashedAt` | `Timestamp \| null` | |
| `purgeAt` | `Timestamp \| null` | `trashedAt + trashRetentionDays`; drives Firestore TTL auto-purge (§8) |
| `remindersEnabled` | `boolean \| null` | `null` = inherit `users/{uid}.reminders.enabled` |
| `reminderLeadDays` | `number \| null` | `null` = inherit global default |
| `budgetRecommendation` | `object` | see §7 |
| `recurringGroupId` | `string \| null` | see §11 |
| `fixedAmount` | `boolean` (optional) | Gastos redesign. `true` = paid with one tap, no amount confirmation. Absent = `false`. Never `true` on a statement remainder |
| `isStatementRemainder` | `boolean` (optional) | Gastos redesign. The group's "whatever is left" expense — see below. Absent = `false`. Needs a `recurringGroupId`; at most one per group (enforced by the forms, not by rules) |
| `statementTotal` | `number \| null` (optional) | Gastos redesign. What the group's statement is expected to charge, in this definition's own `currency`. Set only on a statement remainder; `null` otherwise |
| `recurrenceEnd` | `RecurrenceEnd \| null` (optional) | Gastos redesign. Absent/`null` = never ends. Same shape and rules as on `recurringIncomes` (below) |
| `createdAt` / `updatedAt` | `Timestamp` | |

**Indexed on:** `lifecycleState` (list active definitions needing generation), `categoryId`.

**The four Gastos-redesign fields are absent on definitions created earlier.** Read them as `?? false` / `?? null` and write explicit values, never `undefined`. `firestore.rules` needed no change (`recurringExpenses` only validates the lifecycle state machine).

**Statement remainder.** A group whose statement charges, say, Q 7,000 can hold expenses tracked on their own (subscriptions, Q 200) and one that is simply "everything else". The user types the statement total once (`statementTotal`); the remainder's amount is **derived** — `statementTotal` minus the group's other active members, all in the default currency, never below 0 (`src/lib/statement-remainder.ts`). So `amount` is stored as `0` and must never be read for it: use `resolveDefinitionAmount`. Generation resolves it when it writes each month's instance (the instance's `budgetedAmount` is then a snapshot like any other). A remainder is excluded from the 6-month recommendation (§9), since its amount isn't a budget the user set. Moving it to no group, or to a group that already has one, makes it an ordinary expense again, keeping the amount it last stood for.

**Money rounding.** Amounts are rounded to the currency's own decimals (`src/lib/money.ts`, `CurrencyDefinition.decimals`) once, when stored; `amountInDefaultCurrency` is computed from the *full* exchange rate and rounded once. Exchange rates are never rounded.

**Editing after future instances exist:** already-generated instances are left untouched (snapshot-at-generation model, §6). A definition edit (amount, `dueDay`, currency, etc.) only takes effect starting with the *next* generation cycle.

### `users/{uid}/recurringIncomes/{id}`

Same shape as above minus `budgetRecommendation`/reminder fields, plus:

| Field | Type | Notes |
|---|---|---|
| `frequency` | `'monthly' \| 'biweekly' \| 'weekly'` | FR-5 |
| `dayOfMonth` | `number \| null` | used when `frequency === 'monthly'` |
| `anchorDate` | `Timestamp \| null` | used for `'weekly'`/`'biweekly'` to compute occurrence dates (+7/+14 days from anchor) |
| `fixedAmount` | `boolean` (optional) | Ingresos redesign. `true` = received with one tap, no amount confirmation. Absent = `false`. Only stored for now — the Dashboard doesn't read it yet |
| `recurrenceEnd` | `RecurrenceEnd \| null` (optional) | Ingresos redesign. Absent/`null` = never ends. See below |

**Both optional fields are absent on definitions created earlier.** Firestore refuses to write `undefined`, so code must read them as `?? false` / `?? null` and write explicit values, never `undefined`. `firestore.rules` needed no change: `recurringIncomes` only validates the lifecycle state machine, with no per-field locks.

**`recurrenceEnd`** is one of:

- `{ type: 'lastMonth', lastMonth }` — the last month with a payment (stored as that month's first day). Generation writes nothing after it.
- `{ type: 'count', count, from }` — `count` payments in total, counted from `from` along the definition's own schedule. Deliberately *not* a counter that gets decremented: "payments left" is `count` minus the schedule's payments already generated as of today (`paymentsLeft`, `src/lib/recurrence-end.ts`), so two devices generating the same period can't double-count. `from` is the first day of the starting month for a monthly definition (the generator creates the current month's payment even when its day has passed), or the starting day for weekly/biweekly.

Either way, the first generation pass that finds the definition finished (`hasRecurrenceEnded`) **archives it** — keeping every payment already generated (FR-4d), like any archived definition (FR-4e).

---

## 6. One-time records + generated instances

### `users/{uid}/expenses/{id}` and `users/{uid}/incomes/{id}`

Both collections share this shape (expenses adds budget-specific fields):

| Field | Type | Notes |
|---|---|---|
| `kind` | `'oneTime' \| 'recurringInstance'` | discriminator |
| `recurringExpenseId` / `recurringIncomeId` | `string \| null` | `null` when `kind === 'oneTime'` |
| `name` | `string` | snapshot at creation/generation, editable afterward without touching the definition |
| `categoryId` | `string` | snapshot |
| `date` | `Timestamp` | expense: due date. Income: **expected/due date** (FR-5c) — pre-filled from the recurrence schedule but editable; distinct from `paidDate` below, so a projection can tell "expected" apart from "received" |
| `currency` | `string` | open while the record is unpaid, final once paid (FR-16) |
| `exchangeRateToDefault` | `number` | captured at write time; while unpaid it can still be set — the Panel derives the real rate (`charged / native amount`) when a payment is confirmed — and it is never recalculated once paid (FR-16) |
| `amountInDefaultCurrency` | `number` | denormalized `amount * exchangeRateToDefault`, computed once — avoids reconverting on every aggregate read (FR-18) |
| `rateSource` | `'manual' \| 'fetched'` | FR-17 provenance |
| `budgetedAmount`, `budgetedCurrency` *(expenses only)* | `number \| null`, `string \| null` | snapshot of the recurring definition's `amount`/`currency` at generation time; `null` for `kind === 'oneTime'` (no separate "budget" concept for a one-time purchase) |
| `amount` | `number \| null` | present on **both** collections. Expenses: for `oneTime`, the entered amount (required); for `recurringInstance`, the actual paid amount, `null` until `paid === true`. Incomes: the expected/received amount, editable to match what actually arrived |
| `paid` | `boolean` | applies to **both** collections and **both** `kind` values (FR-3 parity for expenses; FR-5c for income) — expenses: an upcoming/unpaid bill can be logged before it's paid; income: distinguishes expected-but-not-received from received, for projections |
| `paidDate` | `Timestamp \| null` | set when marked paid/received; on income, this is when it actually arrived, separate from the expected `date` above |
| `lifecycleState` | `'active' \| 'archived' \| 'trashed'` | independent per-instance, never cascaded from the parent definition (FR-4e) |
| `trashedFromState` | `'active' \| 'archived' \| null` | |
| `archivedAt` / `trashedAt` | `Timestamp \| null` | |
| `purgeAt` | `Timestamp \| null` | trash auto-purge (§8) |
| `skipped`, `skippedAt` *(recurring instances only)* | `boolean`, `Timestamp \| null` | `kind === 'recurringInstance'` only — `false`/`null` for `kind === 'oneTime'` (Stage 8, Payments Dashboard, §13). Marks a single generated occurrence as intentionally not going to be paid this period, without affecting the parent definition, its generation schedule, or any other instance. Orthogonal to `paid`/`paidDate`, same relationship those two have to `lifecycleState`: `lifecycleState` governs whether the doc is visible at all (active/archived/trashed), `paid` governs payment status, `skipped` governs whether this occurrence counts toward due/overdue — a skipped instance is still `lifecycleState: 'active'` and still appears in History. Setting `paid: true` on a skipped instance also clears `skipped`/`skippedAt` (paying an occurrence implies it's no longer being skipped); the reverse isn't true (marking unpaid doesn't touch `skipped`). |
| `createdAt` / `updatedAt` | `Timestamp` | |

**Document ID strategy:** recurring instances use a **deterministic ID** — `expenses/{recurringExpenseId}_{yyyy-MM}` for monthly expenses, `incomes/{recurringIncomeId}_{yyyy-MM-dd}` for income (date-keyed, since weekly/biweekly can produce multiple occurrences per month). Two devices independently generating "this period's instance" both write to the same doc ID — idempotent, consistent with last-write-wins (NFR-6), no server-side dedup/Cloud Functions needed (Spark plan, NFR-2). One-time records use random auto-IDs.

**Indexed on:** `(lifecycleState, date)` (active list + Archive/Trash views), `(recurringExpenseId, paid, date)` on `expenses` and `(recurringIncomeId, paid, date)` on `incomes` (rolling average + per-definition drill-down — the income variant isn't queried by anything yet, listed for consistency since `incomes` now carries `paid` too, see §6 v1.3), `(categoryId, date)` (budget-vs-actual, FR-6).

**History/reports:** FR-7/FR-8 run as one query each against `expenses`/`incomes`, filtered by `lifecycleState == 'active'` and a `date` range; `kind` just tags display (icon/label). No separate merge step between one-time and recurring-instance records.

**An open recurring instance can already carry an `amount`.** It is `null` until paid, but a user editing an open instance (`updateExpense`) — or applying a definition edit to this month ("also apply to this month", Gastos redesign, `applyChangeToOpenInstance`) — sets it to the amount now expected. `budgetedAmount` stays the original snapshot either way: `firestore.rules` locks it (FR-16), and readers fall back to it only while `amount` is still `null` (`getExpenseAmount`).

---

## 7. Archive/Trash lifecycle (FR-4a–4e)

Single enum `lifecycleState: 'active' | 'archived' | 'trashed'` per document (not two booleans), on every record type that supports it (definitions, instances, one-time records — **not** categories, see §4), plus `trashedFromState` to remember the restore target and `purgeAt` for auto-expiry:

- **FR-4a (archive):** `lifecycleState → 'archived'`, `archivedAt` set. Normal-view queries filter `== 'active'`; Archive view filters `== 'archived'`.
- **FR-4b/4c (trash/restore/purge):** `lifecycleState → 'trashed'`, `trashedFromState` set, `trashedAt` + `purgeAt` set. Restore reads `trashedFromState` back into `lifecycleState`, clears trash fields. Manual purge = `deleteDoc()` on that document only — nothing cascades, since instances/history are separate documents, not children.
- **FR-4d:** guaranteed structurally — a definition and its instances are different documents in different collections.
- **FR-4e:** instance generation only scans `recurringExpenses`/`recurringIncomes` docs with `lifecycleState == 'active'`; archived/trashed definitions are skipped, while already-generated instances keep their own independent `lifecycleState`.

**Trash retention:** auto-purge after N days, not manual-only. `users/{uid}.trashRetentionDays` (default `30`, user-configurable) drives a `purgeAt` timestamp field set whenever a document is trashed. A Firestore TTL policy on `purgeAt` auto-deletes expired trash — free on Spark, no Cloud Functions required (NFR-2).

Changing `trashRetentionDays` is **not retroactive** — only items trashed after the change use the new value; items already in Trash keep the `purgeAt` computed at the time they were trashed.

> **Deployment note:** `purgeAt` only auto-deletes documents if a **Firestore TTL policy** is enabled on that field for each collection. This is not something `firestore.rules` or the TypeScript types create automatically — it must be enabled manually per collection (`recurringExpenses`, `recurringIncomes`, `expenses`, `incomes`, `recurringGroups`) via the Firebase console or `gcloud firestore fields ttls update`. See §14 (Deployment checklist).

---

## 8. Exchange rate handling (FR-14–18)

- Default currency lives once, on `users/{uid}.defaultCurrency`.
- Every expense/income document (a definition's *current* amount, and every instance/one-time record) carries its own `currency` + `exchangeRateToDefault` + denormalized `amountInDefaultCurrency`.
- **Immutability boundary:** a recurring definition's `amount`/`currency`/`exchangeRateToDefault` are mutable (it's a live plan the user edits), but once an instance is generated, those values are copied into `budgetedAmount`/`budgetedCurrency`/`exchangeRateToDefault` on the instance and never touched again by later definition edits. Once an instance/one-time record is **paid**, its own rate/converted-amount are never recalculated — `firestore.rules` locks `currency` and `exchangeRateToDefault` from then on, and an undo can't change them in the same write; while it is still unpaid they stay open, so the Panel can store the real rate when the payment is confirmed (Panel redesign, fase 3). Neither is recalculated by anything else — even if the default currency later changes or a fresh rate is fetched for a *new* record. This satisfies FR-16 exactly.
- If the user changes `defaultCurrency` itself, historical `amountInDefaultCurrency` values on existing records are **not** rewritten — old reports keep converting via each record's stored rate into what was the default currency *at the time*. (Budget recommendation caches are the one exception that must react to this change — see §3 and §7's `status: 'stale'`.)
- **Where a record's rate value comes from (Stage 11 redesign):** a user configures a currency once in Settings → `currencies/{code}` (§3a) — picking it and fetching/entering its rate there. Every expense/income/recurring-definition creation or edit screen then only offers currencies already configured in §3a (plus the default currency itself, implicitly rate `1`), and copies that currency's current `exchangeRateToDefault`/`rateSource` into the record being written. There is no per-transaction rate entry or live-fetch UI anymore — FR-17's live-fetch convenience lives entirely in the §3a configuration screen instead of on every transaction form.

---

## 9. 6-month rolling average & budget recommendations (FR-6a–6d)

**Computed on-the-fly from `expenses` documents, with a denormalized cache for cross-device UX** — not the reverse. The Firebase Spark (free) plan has no Cloud Functions (even within free quota, deploying one requires Blaze), so there's no backend trigger to maintain a server-side aggregate; everything runs client-side. At personal scale, this query is effectively free and offline-capable (FR-10 compliant):

```
query(expenses,
  where('recurringExpenseId', '==', id),
  where('paid', '==', true),
  orderBy('date', 'desc'),
  limit(6))
```

### Denormalized cache — `recurringExpenses/{id}.budgetRecommendation`

Exists only to (a) show recommendation badges across many recurring expenses without N separate queries, and (b) persist accept/dismiss state consistently across devices (FR-6d, FR-12).

```
budgetRecommendation: {
  rollingAverageAmount: number | null,        // in default currency
  sampleSize: number,                          // up to 6; fewer if <6 months of paid history
  computedAt: Timestamp | null,
  suggestedBudgetedAmount: number | null,
  status: 'none' | 'pending' | 'dismissed' | 'accepted' | 'stale',
  dismissedAt: Timestamp | null,
  dismissedAtAverageAmount: number | null,     // lets a dismissal re-surface once the average drifts further
}
```

Recomputed client-side whenever a relevant instance is marked paid/edited/restored, and re-evaluated at read time against the live query result to catch drift missed by a stale cache (e.g. an edit made on another device before this device reconnects). `status: 'stale'` is set in bulk across every recurring expense when `users/{uid}.defaultCurrency` changes (§3), and cleared on next recompute.

### Statement remainder

A statement remainder (§5) has no amount of its own to budget — it is derived from `statementTotal` — so its recommendation is about the **statement total**, in the same `budgetRecommendation` field. The evidence is the group's real monthly totals: the sum of every active, paid `expenses` document with `recurringGroupId == the group` (members and the remainder's own instance), bucketed by the month of `paidDate`, over the last 6 **closed** months that had any payment (the current month is partial; months without payments are skipped, not counted as 0). Query: `where('recurringGroupId', '==', id), where('paid', '==', true)` — equality filters only, no composite index. The drift threshold below applies unchanged. Accepting writes `statementTotal` (the stored `amount` stays `0`).

### Drift threshold (FR-6b/6c)

A recommendation is surfaced when **both** conditions hold:

1. `|rollingAverageAmount - budgetedAmount| / budgetedAmount > ROLLING_AVERAGE_DRIFT_PERCENT` (default `0.10`, i.e. 10%)
2. `|rollingAverageAmount - budgetedAmount| > ROLLING_AVERAGE_DRIFT_FLOOR` (default `20`, in default currency)

Both conditions must hold to avoid noise from small swings on small recurring bills (e.g. a $5 bill swinging 15% is a $0.75 difference — not worth surfacing). Both values are named, tunable constants defined once in code (not hardcoded inline in the calculation function) — see `src/types/firestore.ts`.

### Month-end clamping (`dueDay`)

When `dueDay` (e.g. `31`) doesn't exist in a given month, clamp to the last valid day of that month (e.g. `dueDay = 31` in February → Feb 28 or 29).

### Generation lookahead — catch-up/backfill

Instance generation is **not** lazy/current-period-only. On app launch, the generator scans each active recurring definition from its `startDate` (or last-generated period, whichever is later) forward through the current period and generates every missed instance, so budget tracking has no silent gaps if the app wasn't opened for several months. The "last generated period" is derived by querying `expenses`/`incomes` for the max `date` where `recurringExpenseId`/`recurringIncomeId == id` — cheap given the deterministic ID scheme (§6), no extra field required.

---

## 10. Reminders (FR-19/20)

Two-tier config: `users/{uid}.reminders.{enabled, leadDays}` (global default) and `recurringExpenses/{id}.{remindersEnabled, reminderLeadDays}` (nullable = inherit global) as a per-expense override. Delivery itself (local scheduled notifications, e.g. via `expo-notifications`) is out of scope for the data model, but constrains it: Spark has no server push, so scheduling must be derivable entirely from fields already present (`date`, `paid`, reminder settings) — no additional collection needed.

---

## 11. Recurring groups (FR-21–FR-21e, Stage 18)

_(Supersedes an earlier "one expense doubles as the group parent" design —
built (`parentExpenseId`/`defaultParentRecurringExpenseId`, a tri-state paid
cascade, archive/trash cascade-or-detach) and then abandoned after live
review, before ever merging: the user wanted grouping to work like a real
named container instead of one expense secretly standing in for the group.
Reused the §11 slot and FR-21 numbering rather than renumbering, since
nothing shipped under the old version.)_

Lets a user create a **recurring group** — a named container (e.g.
"Suscripciones") — and assign an expense (recurring or one-time) to it, so
Netflix/Disney+/Google Cloud each stay individually tracked but read
together on the Payments Dashboard.

### `users/{uid}/recurringGroups/{id}`

| Field | Type | Notes |
|---|---|---|
| `name` | `string` | |
| `lifecycleState` | `'active' \| 'archived' \| 'trashed'` | same archive/trash lifecycle as every other record type (§7) |
| `trashedFromState` | `'active' \| 'archived' \| null` | |
| `archivedAt` / `trashedAt` | `Timestamp \| null` | |
| `purgeAt` | `Timestamp \| null` | |
| `createdAt` / `updatedAt` | `Timestamp` | |

That's the entire document — **no amount, date, or paid field**. A group
holds no state of its own; everything shown about it (combined total,
overdue/upcoming/completed placement) is derived at render time from its
current members (`src/lib/recurring-groups.ts`), same reasoning as
§9's on-the-fly rolling average.

### Membership

- `recurringExpenses/{id}` gains `recurringGroupId: string | null` — a
  persistent default. Every instance generated from that definition copies
  it verbatim (`recurring-generation.ts`); changing the definition's
  membership only affects instances generated from that point forward
  (same forward-only convention as any other definition edit, §5).
- `expenses/{id}` (both `kind` values — §6's shared `ExpenseRecordShared`)
  also carries `recurringGroupId: string | null` directly, independent of
  its definition's own value. A one-time expense is assigned the same way
  a category is: picked once, no auto-inheritance path since it has no
  definition to inherit from. An already-generated recurring instance can
  also be reassigned/cleared ad hoc (the Payments Dashboard's "Grupo…" row
  action) without touching its definition's own default.
- Income is out of scope — `recurringGroupId` only exists on the expenses
  side.
- No `firestore.rules` change needed: neither field is locked, and rules
  don't enumerate an allowed-field whitelist.

### Payments Dashboard placement (extends §13 below)

`src/lib/recurring-groups.ts`'s `buildDashboardSections` runs after §13's
existing overdue/upcoming/completed bucketing: it gathers a group's
current members from *all three* buckets (a partially-settled group can
have some members already paid-this-cycle and others still open), then
places one header entry for the whole group into a single bucket:

- `computeGroupSubtotal` — sum of members' `amountInDefaultCurrency`; shown
  next to the group's name.
- `groupBucket` — `'completed'` once every member is paid or skipped;
  otherwise `'overdue'` if any unpaid member is past due, else
  `'upcoming'`. A partial payment therefore leaves the group in an open
  bucket, carrying *all* its members (not just the still-unpaid ones), so
  the header always reflects the group's full membership.

A member folded into a group header is removed from that bucket's plain
row list, so it isn't shown twice. A group whose `lifecycleState` isn't
`'active'` renders no header at all — its members fall back to plain,
ungrouped rows (archiving/trashing the container doesn't touch
`recurringGroupId` on its members, so restoring the group later brings the
grouped view back for free).

### Archive/Trash/restore

A member (one-time expense or recurring instance) is archived/trashed/
restored completely independently of its group and of its other
members — the group holds no state to cascade, so there is no
cascade-or-detach decision to make (unlike a hierarchical parent/child
model would need). The group entity itself goes through the same plain
archive/trash/restore lifecycle as any other record (`recurring-groups.ts`
store) — archiving it only hides its header; it does not detach members.

## 12. Open design decisions (not yet resolved — revisit before they become load-bearing)

1. **Actual-paid currency diverging from budgeted currency**: modeled as allowed (an instance's `amount`/`currency` are independent from `budgetedAmount`/`budgetedCurrency`), since a user might budget in one currency but actually pay in another that period. The SRS doesn't address this scenario explicitly.
2. **Budget change history/versioning**: no dedicated "budget changed from X to Y on date Z" log exists — each generated instance implicitly preserves the budgeted amount at that time via its own `budgetedAmount` snapshot, but there's no explicit version list if a future chart needs to show *when within a month gap* a budget changed.
3. **Schema versioning**: per SRS §10, explicitly deferred/out of scope — no `schemaVersion` field exists on any document; future breaking changes will need an ad hoc migration.

---

## 13. Payments Dashboard view logic (Stage 8)

Read-only view logic, not a new collection or write path (skip's schema
addition is covered in §6). Documented here because the grouping rule has
real bugs if misread, and because it establishes a **standing product
principle for this feed going forward**, not just a Stage 8 detail:

> An unpaid `expenses`/`incomes` instance never leaves the dashboard on
> its own, no matter how old. It only exits via one of exactly four
> explicit user actions: **paid, archived, deleted, or skipped.**

Given that, the dashboard groups every `lifecycleState: 'active'`
expense/income row (one-time and recurring instance, merged client-side —
no new query, see §1's reasoning for why `expenses`/`incomes` are each a
single top-level collection already) into exactly three groups:

1. **Overdue unpaid** — `date < today && paid === false && skipped !== true`,
   ascending by `date` (oldest first). Spans every cycle, not just the
   current one — an unpaid item from 3 cycles ago still appears here.
2. **Upcoming unpaid** — `date >= today && paid === false && skipped !== true`,
   ascending by `date` (soonest first).
3. **Completed this cycle** — `paid === true || skipped === true`, where
   the **action timestamp** (`paidDate` for paid, `skippedAt` for
   skipped) falls within the current calendar-month cycle. Sorted
   descending by that same action timestamp.

**Group 3 is keyed by the action timestamp, never by `date`.** An item
overdue by 3 months that gets paid today shows in "Completed this cycle"
*today* (`paidDate = today`), regardless of how old its `date` is — "what
did I clear this cycle" is about when the money moved, not when it was
originally due. At cycle rollover, group-3 items simply stop being
surfaced on this dashboard (paid items remain visible in History via
`paidDate`, unaffected; `skipped`/`skippedAt` are never cleared, they
just stop matching "current cycle"). Still-unpaid items are unaffected by
rollover and continue in groups 1–2 until acted on.

**No document duplication:** a late payment settled today is still one
document — `date` (original due date) and `paidDate` (when actually paid)
are two fields on the same doc, never a clone.

**Cycle definition:** calendar month, computed by a single centralized
`getCurrentCycleRange()` utility (`src/lib/cycle.ts`) rather than inlined
month-math at each call site — deliberately, so a future configurable
cycle length (e.g. weekly/quincena, backlogged, not in scope for Stage 8)
only needs one function's implementation to change.

**Out of scope for Stage 8:** browsing *past* cycles (e.g. "what did I
pay in April"). That's cash-basis budget-vs-actual reporting, belongs to
Stage 13, and is computed from `paidDate` at that time — Stage 8's
dashboard only ever shows the live/current state.

---

## 14. Deployment checklist

Steps that don't happen automatically from `firestore.rules` or app code deploys — must be done manually (once per environment/project):

- [ ] **Enable Firestore TTL policy on `purgeAt`** for each of: `recurringExpenses`, `recurringIncomes`, `expenses`, `incomes`, `recurringGroups` (the last only as a safety net: a group is trashed and purged in one action, so one only lingers in Trash if that purge never reached the server) (per-user subcollections — TTL policies are configured per collection group, so this covers all `users/{uid}/...` instances at once). Without this, trashed documents accumulate forever instead of auto-purging per `trashRetentionDays` (§7).
- [ ] Deploy `firestore.rules` (`firebase deploy --only firestore:rules`).
- [ ] Create composite indexes as query patterns are implemented and Firestore's console/CLI flags them as missing (see per-collection "Indexed on" notes in §4–§6 for the expected set: `(type, lifecycleState, order)` on `categories`; `lifecycleState` and `categoryId` on `recurringExpenses`/`recurringIncomes`; `(lifecycleState, date)`, `(categoryId, date)` on both `expenses`/`incomes`, plus `(recurringExpenseId, paid, date)` on `expenses` and `(recurringIncomeId, paid, date)` on `incomes`).

---

## 15. Change log

- **1.0 (2026-07-07):** Initial approved model for Stage 1.
- **1.1 (2026-07-07):** Added TTL deployment note (§7) and deployment checklist (§13) — `purgeAt` requires manually enabling a Firestore TTL policy per collection; this isn't created automatically by rules or app code.
- **1.2 (2026-07-07):** Fixed §6 field scoping, caught while writing `src/types/firestore.ts` — `amount` was mistakenly tagged "(expenses only)" (incomes need it too, to record the received/expected amount); `paid`/`paidDate` were untagged and read as shared, but income has no paid/unpaid concept (FR-5c's editable `date` already covers "when income arrived").
- **1.3 (2026-07-07):** SRS FR-5c updated to add a paid/received toggle for income (projection support — expected vs. actually received). `paid`/`paidDate` now apply to `incomes` too, mirroring `expenses` exactly; `date` on income is redefined as the expected/due date only, distinct from `paidDate`. Supersedes 1.2's income-has-no-paid-gate note.
- **1.4 (2026-07-07):** Doc cleanup — fixed section numbering (skipped straight from §11 to old §13, no §12; renumbered to §12/§13). Added the `(recurringIncomeId, paid, date)` index note alongside the existing `(recurringExpenseId, paid, date)` one in §6 and §12, for consistency now that `incomes` carries `paid` too (v1.3) — not queried by anything yet.
- **1.5 (2026-07-11):** SRS §11 roadmap change inserted a new Stage 8 (Payments Dashboard) ahead of the former Stage 8 (Auth), pushing everything after it back by one. Added `skipped`/`skippedAt` fields to §6, scoped to `kind === 'recurringInstance'` only on `expenses`/`incomes` (not one-time records, not the recurring definitions themselves) — orthogonal to `paid`/`paidDate` the same way those are orthogonal to `lifecycleState`. Added new §12 documenting the Payments Dashboard's three-group, cycle-based grouping/sort rule (renumbering old §12/§13 Deployment checklist/Change log to §13/§14) — no new collections, no new Firestore indexes; the dashboard is a client-side merge of the already-fully-synced `expenses`/`incomes` listeners.
- **1.6:** Stage 18's first design — expense grouping via one expense acting
  as a "group parent" (`parentExpenseId`/`defaultParentRecurringExpenseId`,
  paid cascade, archive/trash cascade-or-detach). Built in full, then
  abandoned after live review before merging — see 1.7 below.
- **1.7 (2026-09-08):** Replaced 1.6's abandoned parent/child design with
  **recurring groups** — a real `recurringGroups/{id}` container
  (`name` + lifecycle only, no amount/date/paid state of its own) that an
  expense (recurring or one-time) points at via `recurringGroupId`. Added
  new §11 documenting the collection, membership fields, Payments Dashboard
  placement rule (derived subtotal + bucket from current members, no
  cascade), and archive/trash independence (renumbering old §11–§14 to
  §12–§15). Reuses the FR-21 numbering from the abandoned design rather
  than incrementing past it, since nothing shipped under the old numbering.
- **1.8 (2026-10-01):** Ingresos redesign (`.claude/design/pages/07-ingresos.md`). Added optional `fixedAmount` and `recurrenceEnd` to `recurringIncomes` (§5) and documented that they're absent on older definitions. No `firestore.rules` change and no migration.
- **1.9 (2026-10-03):** Gastos redesign (`.claude/design/pages/06-gastos.md`), fases 1–2. Added optional `fixedAmount`, `isStatementRemainder`, `statementTotal` and `recurrenceEnd` to `recurringExpenses` (§5), absent on older definitions; documented the statement remainder's derived amount and the money-rounding rule. No `firestore.rules` change and no migration.
- **1.10 (2026-10-03):** Gastos redesign, fases 3–4. No schema change. Documented that an open recurring instance may carry an `amount` (§6) and that a statement remainder's open instance is kept in step with its group by `syncOpenRemainderInstances`.
- **1.11 (2026-10-04):** Panel redesign, fase 3 (rules). No schema change. `firestore.rules`: `currency` and `exchangeRateToDefault` on `expenses`/`incomes` are now locked only once the record is paid (`rateIsOpenOrUnchanged`), instead of always — so the real rate can be stored when a payment is confirmed. Documented in §6 and §8.
- **1.12 (2026-10-04):** Statement remainder recommendation. No schema, rules or index change. §9 documents that a remainder's `budgetRecommendation` is about its `statementTotal`, judged against the group's real monthly totals.
- **1.13 (2026-10-04):** Balance adjustment (FR-22). One optional field, `isAdjustment`, on `categories` (§4) to mark the hidden category that holds adjustments. No change to `expenses`/`incomes`, `firestore.rules` or indexes — an adjustment is an ordinary paid expense or income in that category.
- **1.14 (2026-10-04):** Balance adjustment, follow-up. No schema change. §4 documents that adjustments count only in the Overall balance, not in any month's figures (a large income adjustment had made "received this month" show the whole correction).
