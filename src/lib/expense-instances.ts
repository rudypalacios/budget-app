import type { WithId } from '@/lib/firebase/firestore.types';
import { clampDueDay } from '@/store/recurring-schedule';
import type { ExpenseRecord, RecurringExpenseInstance } from '@/types/firestore';

type ExpenseInstance = WithId<RecurringExpenseInstance>;

function isInstanceOf(expense: WithId<ExpenseRecord>, definitionId: string) {
  return expense.kind === 'recurringInstance' && expense.recurringExpenseId === definitionId;
}

function isInMonth(expense: { date: { toDate(): Date } }, reference: Date): boolean {
  const date = expense.date.toDate();
  return date.getFullYear() === reference.getFullYear() && date.getMonth() === reference.getMonth();
}

// The generated instance of a recurring expense that is still open this month
// (neither paid nor skipped). What archiving/deleting the definition has to
// ask about, and what "apply to this month too" edits — stopping or editing
// the definition doesn't touch an instance that already exists. A monthly
// expense has at most one, so this is the first (or none).
export function openInstanceThisMonth(
  definitionId: string,
  expenses: readonly WithId<ExpenseRecord>[],
  reference: Date,
): ExpenseInstance | undefined {
  return expenses.find(
    (expense): expense is ExpenseInstance =>
      isInstanceOf(expense, definitionId) &&
      expense.lifecycleState === 'active' &&
      !expense.paid &&
      !(expense as RecurringExpenseInstance).skipped &&
      isInMonth(expense, reference),
  );
}

export type CurrentMonthState = 'open' | 'paid' | 'skipped' | 'none';

// What this month holds for a recurring expense, deciding what the edit form
// offers: an open instance can take the change ("apply to this month too"), a
// paid one never changes, and a skipped one makes the change start next month.
export function currentMonthState(
  definitionId: string,
  expenses: readonly WithId<ExpenseRecord>[],
  reference: Date,
): CurrentMonthState {
  if (openInstanceThisMonth(definitionId, expenses, reference)) return 'open';

  const thisMonth = expenses.filter(
    (expense): expense is ExpenseInstance =>
      isInstanceOf(expense, definitionId) &&
      expense.lifecycleState === 'active' &&
      isInMonth(expense, reference),
  );
  if (thisMonth.some((expense) => expense.paid)) return 'paid';
  if (thisMonth.some((expense) => expense.skipped)) return 'skipped';
  return 'none';
}

// What an edit changes on an open instance. Each field is `undefined` when
// the edit leaves it alone.
export type InstanceChange = {
  // Only when the definition's currency didn't change: an instance keeps the
  // currency and rate it was written with (firestore.rules locks both), so an
  // amount in another currency can't be copied onto it.
  amount?: number;
  dueDay?: number;
  recurringGroupId?: string | null;
};

export type InstancePatch = {
  amount?: number;
  amountInDefaultCurrency?: number;
  date?: Date;
  recurringGroupId?: string | null;
};

// `roundInDefault` rounds the converted amount in the default currency.
export function instancePatchFor(
  instance: Pick<RecurringExpenseInstance, 'exchangeRateToDefault'> & { date: Date },
  change: InstanceChange,
  roundInDefault: (value: number) => number,
): InstancePatch {
  const patch: InstancePatch = {};
  if (change.amount !== undefined) {
    patch.amount = change.amount;
    patch.amountInDefaultCurrency = roundInDefault(change.amount * instance.exchangeRateToDefault);
  }
  if (change.dueDay !== undefined) {
    const { date } = instance;
    const day = clampDueDay(date.getFullYear(), date.getMonth(), change.dueDay);
    patch.date = new Date(date.getFullYear(), date.getMonth(), day);
  }
  if (change.recurringGroupId !== undefined) patch.recurringGroupId = change.recurringGroupId;
  return patch;
}

// Whether an edit changes something that affects payments — what decides if
// the "saved" message talks about this month or next. For a statement
// remainder `amount` is its statement total.
export function changesPayments(
  before: { amount: number; currency: string; dueDay: number; recurringGroupId: string | null },
  after: typeof before,
): boolean {
  return (
    before.amount !== after.amount ||
    before.currency !== after.currency ||
    before.dueDay !== after.dueDay ||
    before.recurringGroupId !== after.recurringGroupId
  );
}
