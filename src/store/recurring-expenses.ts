import { createCollectionStore } from './create-collection-store';
import {
  budgetedFigurePatch,
  canRevertRecommendation,
  computeBudgetRecommendation,
  type RecommendationAction,
  type RecommendationSnapshot,
} from '@/lib/budget-recommendation';
import { firestoreClient } from '@/lib/firebase/firestore';
import type { WithId } from '@/lib/firebase/firestore.types';
import {
  archiveTransition,
  restoreTransition,
  trashTransition,
  unarchiveTransition,
} from '@/lib/lifecycle-transitions';
import { roundMoney } from '@/lib/money';
import { monthlyGroupTotals } from '@/lib/statement-recommendation';
import { toStoredRecurrenceEnd, type RecurrenceEndDates } from '@/lib/recurrence-end';
import {
  findGroupRemainder,
  isStatementRemainder,
  resolveDefinitionAmount,
} from '@/lib/statement-remainder';
import { toTimestamp } from '@/lib/timestamp';
import { trimName } from '@/lib/text-input';
import { getDefaultCurrency } from './default-currency';
import { useSessionStore } from './session';
import { useUserSettingsStore } from './user-settings';
import type {
  ArchivableState,
  BudgetRecommendation,
  CurrencyCode,
  ExpenseRecord,
  RecurringExpense,
} from '@/types/firestore';

const store = createCollectionStore<RecurringExpense>('recurringExpenses');

export const useRecurringExpensesStore = store.useStore;
export const subscribeRecurringExpenses = store.subscribe;

const EMPTY_BUDGET_RECOMMENDATION: BudgetRecommendation = {
  rollingAverageAmount: null,
  sampleSize: 0,
  computedAt: null,
  suggestedBudgetedAmount: null,
  status: 'none',
  dismissedAt: null,
  dismissedAtAverageAmount: null,
};

export type NewRecurringExpenseInput = {
  name: string;
  categoryId: string;
  // What the user typed. For a statement remainder this is the statement
  // total, not an amount: the remainder's own amount is derived (see
  // src/lib/statement-remainder.ts) and stored as 0.
  amount: number;
  currency: CurrencyCode;
  exchangeRateToDefault: number;
  dueDay: number;
  startDate: Date;
  // Stage 18 redo (FR-21, data-model.md §11) — optional recurringGroups/{id}
  // membership. null/omitted = ungrouped.
  recurringGroupId?: string | null;
  // Gastos redesign (data-model.md §5). Omitted = not fixed / not the
  // remainder / never ends.
  fixedAmount?: boolean;
  isStatementRemainder?: boolean;
  recurrenceEnd?: RecurrenceEndDates | null;
};

export function addRecurringExpense(input: NewRecurringExpenseInput) {
  const isRemainder = input.isStatementRemainder === true;
  const typedAmount = roundMoney(input.amount, input.currency);
  const doc: Omit<RecurringExpense, 'createdAt' | 'updatedAt'> = {
    name: trimName(input.name),
    categoryId: input.categoryId,
    amount: isRemainder ? 0 : typedAmount,
    currency: input.currency,
    exchangeRateToDefault: input.exchangeRateToDefault,
    dueDay: input.dueDay,
    startDate: toTimestamp(input.startDate),
    remindersEnabled: null,
    reminderLeadDays: null,
    budgetRecommendation: EMPTY_BUDGET_RECOMMENDATION,
    recurringGroupId: input.recurringGroupId ?? null,
    // The remainder has no amount to confirm, so it is never "fixed".
    fixedAmount: isRemainder ? false : (input.fixedAmount ?? false),
    isStatementRemainder: isRemainder,
    statementTotal: isRemainder ? typedAmount : null,
    recurrenceEnd: toStoredRecurrenceEnd(input.recurrenceEnd),
    lifecycleState: 'active',
    trashedFromState: null,
    archivedAt: null,
    trashedAt: null,
    purgeAt: null,
  };
  return store.add(doc);
}

type EditableRecurringExpenseFields = Pick<
  RecurringExpense,
  | 'name'
  | 'categoryId'
  | 'amount'
  | 'currency'
  | 'exchangeRateToDefault'
  | 'dueDay'
  | 'startDate'
  | 'recurringGroupId'
  | 'fixedAmount'
  | 'isStatementRemainder'
>;

// `amount` is what the user typed: for a statement remainder (already one, or
// being made one by this patch) it is the statement total. `recurrenceEnd`
// takes plain dates and is stored as Timestamps; `null` clears the end.
export type RecurringExpensePatch = Partial<EditableRecurringExpenseFields> & {
  recurrenceEnd?: RecurrenceEndDates | null;
};

// Editing amount changes whether drift holds against the (now-current)
// budgeted amount, even with no new paid instance — recompute right after,
// passing the just-written amount directly rather than re-reading store
// state, since the collection listener that backs it may not have caught up
// with this write yet. Converted to defaultCurrency before handing off to
// recomputeBudgetRecommendation (see that function's own comment) — the
// exchange rate itself isn't subject to the same race: if this same patch
// changed it, patch.exchangeRateToDefault is the just-submitted value
// directly (no read needed); otherwise it's an unrelated, previously-settled
// field, so a store read for it carries no staleness risk here.
//
// A statement remainder is the exception: its amount is derived, so it is
// never written (stored as 0) and never recomputes a recommendation. Moving
// it to no group, or to a group that already has a remainder, makes it an
// ordinary expense again, keeping the amount it last stood for.
export async function updateRecurringExpense(id: string, patch: RecurringExpensePatch) {
  const state = store.useStore.getState();
  const definition = state.items.find((item) => item.id === id);
  const { recurrenceEnd, ...fields } = patch;
  const currency = fields.currency ?? definition?.currency;

  const wasRemainder = !!definition && isStatementRemainder(definition);
  const movesGroup = 'recurringGroupId' in fields;
  const newGroupId = movesGroup ? fields.recurringGroupId : definition?.recurringGroupId;
  const losesRemainderToGroup =
    wasRemainder &&
    fields.isStatementRemainder === undefined &&
    movesGroup &&
    (!newGroupId || !!findGroupRemainder(newGroupId, state.items, id));
  const isRemainder = losesRemainderToGroup ? false : (fields.isStatementRemainder ?? wasRemainder);

  const stored: Partial<RecurringExpense> = {
    ...fields,
    ...(fields.name !== undefined ? { name: trimName(fields.name) } : {}),
    ...(recurrenceEnd !== undefined ? { recurrenceEnd: toStoredRecurrenceEnd(recurrenceEnd) } : {}),
  };

  if (isRemainder) {
    stored.isStatementRemainder = true;
    stored.fixedAmount = false;
    // A suggestion computed while it was an ordinary expense (from its own
    // instances) means nothing for a statement total.
    if (!wasRemainder) stored.budgetRecommendation = EMPTY_BUDGET_RECOMMENDATION;
    if (fields.amount !== undefined) {
      stored.statementTotal = roundMoney(fields.amount, currency);
      stored.amount = 0;
    }
  } else {
    if (fields.amount !== undefined) stored.amount = roundMoney(fields.amount, currency);
    if (losesRemainderToGroup && definition) {
      stored.isStatementRemainder = false;
      stored.statementTotal = null;
      stored.amount = resolveDefinitionAmount(definition, state.items, getDefaultCurrency()).amount;
    } else if (fields.isStatementRemainder === false) {
      stored.statementTotal = null;
    }
  }

  await store.update(id, stored);

  // Only an existing remainder: the store state recomputeBudgetRecommendation
  // reads may not show a just-converted one yet (the listener lags the write).
  if (wasRemainder && isRemainder && stored.statementTotal != null) {
    const exchangeRateToDefault =
      fields.exchangeRateToDefault ?? definition?.exchangeRateToDefault ?? 1;
    await recomputeBudgetRecommendation(
      id,
      roundMoney(stored.statementTotal * exchangeRateToDefault, getDefaultCurrency()),
    );
  }
  if (!isRemainder && stored.amount !== undefined) {
    const exchangeRateToDefault =
      fields.exchangeRateToDefault ?? definition?.exchangeRateToDefault ?? 1;
    await recomputeBudgetRecommendation(
      id,
      roundMoney(stored.amount * exchangeRateToDefault, getDefaultCurrency()),
    );
  }
}

// FR-4a/4b/4e (data-model.md §7) — archiving/trashing a definition only
// flips its own lifecycleState; it never cascades to already-generated
// instances (separate documents, see expenses.ts's archiveExpense/
// trashExpense). recurring-generation.ts already scans only
// lifecycleState === 'active' definitions, so this stops future generation
// for free once one of these is called (FR-4e).
export function archiveRecurringExpense(id: string) {
  return store.update(id, archiveTransition(new Date()));
}

export function trashRecurringExpense(id: string) {
  const definition = store.useStore.getState().items.find((item) => item.id === id);
  if (!definition)
    throw new Error(`recurringExpenses store: trashRecurringExpense(${id}) — not found`);
  const trashRetentionDays = useUserSettingsStore.getState().data?.trashRetentionDays ?? 30;
  return store.update(
    id,
    trashTransition(definition.lifecycleState as ArchivableState, new Date(), trashRetentionDays),
  );
}

// Archive screen's Restore for an archived (never trashed) record — see
// unarchiveTransition.
export function unarchiveRecurringExpense(id: string) {
  return store.update(id, unarchiveTransition());
}

// Engine-only for now (Stage 12) — no UI calls this yet, restore/purge get a
// real screen in Stage 17. Exercised by unit tests in the meantime.
export function restoreRecurringExpense(id: string) {
  const definition = store.useStore.getState().items.find((item) => item.id === id);
  if (!definition?.trashedFromState) {
    throw new Error(
      `recurringExpenses store: restoreRecurringExpense(${id}) — not currently trashed`,
    );
  }
  return store.update(id, restoreTransition(definition.trashedFromState, definition.archivedAt));
}

export function purgeRecurringExpense(id: string) {
  return store.remove(id);
}

// Statement remainder (Panel fase 3a decision): the "budget" is the statement
// total, the evidence is the sum the group actually paid per closed month
// (src/lib/statement-recommendation.ts). Reads every paid expense of the
// group — equality filters only, so no composite index — and keeps the active
// ones; a group has a handful of members, so even years of history stay small.
async function recomputeRemainderRecommendation(
  uid: string,
  definition: WithId<RecurringExpense>,
  budgetedAmountInDefaultCurrencyOverride: number | undefined,
): Promise<void> {
  const groupId = definition.recurringGroupId;
  const defaultCurrency = getDefaultCurrency();
  const budgetedAmount =
    budgetedAmountInDefaultCurrencyOverride ??
    roundMoney(
      (definition.statementTotal ?? 0) * definition.exchangeRateToDefault,
      defaultCurrency,
    );
  // Without a group or a typed total there is nothing to compare.
  if (!groupId || !(budgetedAmount > 0)) return;

  const paid = await firestoreClient.getDocs<ExpenseRecord>(`users/${uid}/expenses`, {
    where: [
      ['recurringGroupId', '==', groupId],
      ['paid', '==', true],
    ],
  });
  const payments = paid.flatMap((expense) =>
    expense.lifecycleState === 'active' && expense.paidDate
      ? [
          {
            paidDate: expense.paidDate.toDate(),
            amountInDefaultCurrency: expense.amountInDefaultCurrency,
          },
        ]
      : [],
  );

  const budgetRecommendation = computeBudgetRecommendation({
    paidInstanceAmounts: monthlyGroupTotals(payments, new Date(), defaultCurrency),
    budgetedAmount,
    now: new Date(),
    previousStatus: definition.budgetRecommendation.status,
    dismissedAtAverageAmount: definition.budgetRecommendation.dismissedAtAverageAmount,
  });
  await store.update(definition.id, { budgetRecommendation });
}

// FR-6a/data-model.md §9: recomputes the 6-month rolling average + drift
// status from the definition's last 6 paid instances.
// `budgetedAmountInDefaultCurrencyOverride` lets a caller that just wrote a
// new `amount` (updateRecurringExpense above) pass that value straight
// through instead of racing the collection listener's eventual-consistency
// window — the name spells out that it must already be converted, since
// `paidInstanceAmounts` below is always in defaultCurrency
// (`amountInDefaultCurrency`) and computeBudgetRecommendation's drift math
// assumes both sides of the comparison share a currency. Previously this
// took a raw override straight in the record's own currency and fell back to
// bare `definition.amount` the same way — comparing a possibly-foreign-currency
// number against a defaultCurrency average, which could both misfire a
// recommendation that wasn't real drift and suppress one that was.
export async function recomputeBudgetRecommendation(
  id: string,
  budgetedAmountInDefaultCurrencyOverride?: number,
): Promise<void> {
  const uid = useSessionStore.getState().uid;
  if (!uid) return;
  const definition = store.useStore.getState().items.find((item) => item.id === id);
  if (!definition) return;
  // The remainder's amount is derived: what can drift is its statement total,
  // judged against what the group really cost each month.
  if (isStatementRemainder(definition)) {
    await recomputeRemainderRecommendation(
      uid,
      definition,
      budgetedAmountInDefaultCurrencyOverride,
    );
    return;
  }

  const paidInstances = await firestoreClient.getDocs<ExpenseRecord>(`users/${uid}/expenses`, {
    where: [
      ['recurringExpenseId', '==', id],
      ['paid', '==', true],
    ],
    orderBy: [['date', 'desc']],
    limit: 6,
  });

  const budgetRecommendation = computeBudgetRecommendation({
    paidInstanceAmounts: paidInstances.map((instance) => instance.amountInDefaultCurrency),
    budgetedAmount:
      budgetedAmountInDefaultCurrencyOverride ??
      definition.amount * definition.exchangeRateToDefault,
    now: new Date(),
    previousStatus: definition.budgetRecommendation.status,
    dismissedAtAverageAmount: definition.budgetRecommendation.dismissedAtAverageAmount,
  });

  await store.update(id, { budgetRecommendation });
}

// data-model.md §9: "re-evaluated at read time... to catch drift missed by
// a stale cache" — resolves every recurringExpenses/{id}.budgetRecommendation
// that a bulk `status: 'stale'` write (e.g. defaultCurrency change, see
// markBudgetRecommendationsStale in user-settings.ts) left needing a real
// recompute. Call once when a screen that displays recommendations mounts.
export async function recomputeStaleBudgetRecommendations(): Promise<void> {
  const staleIds = store.useStore
    .getState()
    .items.filter(
      (item) => item.lifecycleState === 'active' && item.budgetRecommendation.status === 'stale',
    )
    .map((item) => item.id);

  await Promise.all(staleIds.map((id) => recomputeBudgetRecommendation(id)));
}

// FR-6d: auto-updates the budgeted amount to match the suggested figure and
// marks the recommendation accepted. A later recompute (next paid instance,
// or the next markBudgetRecommendationsStale-triggered pass) naturally
// re-evaluates drift against the new amount — no special "un-accept" path.
export function acceptBudgetRecommendation(id: string) {
  const definition = store.useStore.getState().items.find((item) => item.id === id);
  if (!definition) {
    throw new Error(`recurringExpenses store: acceptBudgetRecommendation(${id}) — not found`);
  }
  // suggestedBudgetedAmount is always in defaultCurrency (derived from paid
  // instances' amountInDefaultCurrency, see recomputeBudgetRecommendation),
  // but `amount` is denominated in this definition's own `currency` — divide
  // back through exchangeRateToDefault so amount * exchangeRateToDefault
  // still equals the accepted figure, instead of silently reinterpreting a
  // foreign-currency amount as if it were already in defaultCurrency.
  const suggested = definition.budgetRecommendation.suggestedBudgetedAmount;
  if (suggested === null) return Promise.resolve();

  return store.update(id, {
    // For a statement remainder this is its statement total (amount stays 0).
    ...budgetedFigurePatch(
      definition,
      roundMoney(suggested / definition.exchangeRateToDefault, definition.currency),
    ),
    budgetRecommendation: { ...definition.budgetRecommendation, status: 'accepted' },
  });
}

// FR-6d: keeps the current budgeted amount. dismissedAtAverageAmount records
// the average at the moment of dismissal so a later recompute only
// re-surfaces the recommendation once the average has drifted even further
// (see computeBudgetRecommendation's staysDismissed logic).
export function dismissBudgetRecommendation(id: string) {
  const definition = store.useStore.getState().items.find((item) => item.id === id);
  if (!definition) {
    throw new Error(`recurringExpenses store: dismissBudgetRecommendation(${id}) — not found`);
  }

  return store.update(id, {
    budgetRecommendation: {
      ...definition.budgetRecommendation,
      status: 'dismissed',
      dismissedAt: toTimestamp(new Date()),
      dismissedAtAverageAmount: definition.budgetRecommendation.rollingAverageAmount,
    },
  });
}

// Fase 7 Undo for Accept/Keep on a budget recommendation. Goes through
// store.update directly because updateRecurringExpense only takes
// user-editable fields, and budgetRecommendation isn't one. Returns false
// (and writes nothing) when canRevertRecommendation says the definition has
// moved on since the action.
export function revertBudgetRecommendation(
  id: string,
  snapshot: RecommendationSnapshot,
  action: RecommendationAction,
): Promise<boolean> {
  const current = store.useStore.getState().items.find((item) => item.id === id);
  if (!current || !canRevertRecommendation(current, snapshot, action)) {
    return Promise.resolve(false);
  }
  return store
    .update(id, {
      ...budgetedFigurePatch(current, snapshot.amount),
      budgetRecommendation: snapshot.budgetRecommendation,
    })
    .then(() => true);
}
