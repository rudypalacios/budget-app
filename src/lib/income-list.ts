import type { WithId } from '@/lib/firebase/firestore.types';
import { computeIncomeOccurrenceDates } from '@/store/recurring-schedule';
import type { IncomeRecord, RecurringIncome } from '@/types/firestore';

type RecurrenceFields = Pick<
  RecurringIncome,
  'frequency' | 'dayOfMonth' | 'anchorDate' | 'startDate'
>;

type IncomeDefinition = RecurrenceFields &
  Pick<RecurringIncome, 'amount' | 'exchangeRateToDefault'>;

function toDate(timestamp: { toDate(): Date }): Date {
  return timestamp.toDate();
}

// How many times a recurring income pays in the given calendar month, from
// the same schedule math the generator uses — so a weekly income counts 4 or
// 5 depending on the month, instead of the 52/12 approximation. A month
// before the definition's start date has none.
export function occurrencesInMonth(definition: RecurrenceFields, reference: Date): number {
  const monthStart = new Date(reference.getFullYear(), reference.getMonth(), 1);
  const monthEnd = new Date(reference.getFullYear(), reference.getMonth() + 1, 0);
  const startDate = toDate(definition.startDate);
  const anchorDate = definition.anchorDate ? toDate(definition.anchorDate) : null;

  if (definition.frequency === 'monthly') {
    return startDate <= monthEnd ? 1 : 0;
  }

  return computeIncomeOccurrenceDates(
    {
      frequency: definition.frequency,
      startDate,
      dayOfMonth: definition.dayOfMonth,
      anchorDate,
    },
    null,
    monthEnd,
  ).filter((date) => date >= monthStart).length;
}

// What the active recurring incomes add up to in the given month, in the
// default currency: amount × the rate stored on the definition × how many
// times it pays that month.
export function expectedRecurringIncome(
  definitions: readonly IncomeDefinition[],
  reference: Date,
): number {
  return definitions.reduce(
    (total, definition) =>
      total +
      definition.amount *
        definition.exchangeRateToDefault *
        occurrencesInMonth(definition, reference),
    0,
  );
}

// 0 = Sunday … 6 = Saturday — the weekday a weekly/biweekly income pays on,
// taken from its reference date (anchorDate, falling back to startDate).
export function paymentWeekday(definition: Pick<RecurringIncome, 'anchorDate' | 'startDate'>) {
  return toDate(definition.anchorDate ?? definition.startDate).getDay();
}

// The generated instances of a recurring income that are still open this
// month (neither received nor skipped; weekly/biweekly incomes can have
// several). What archiving/deleting the definition has to ask about, and what
// "apply to this month too" edits — stopping or editing the definition
// doesn't touch an instance that already exists.
export function openInstancesThisMonth(
  definitionId: string,
  incomes: readonly WithId<IncomeRecord>[],
  reference: Date,
): WithId<IncomeRecord>[] {
  return incomes.filter((income) => {
    if (income.kind !== 'recurringInstance') return false;
    if (income.recurringIncomeId !== definitionId) return false;
    if (income.paid || income.skipped || income.lifecycleState !== 'active') return false;
    const date = toDate(income.date);
    return (
      date.getFullYear() === reference.getFullYear() && date.getMonth() === reference.getMonth()
    );
  });
}

export function openInstanceThisMonth(
  definitionId: string,
  incomes: readonly WithId<IncomeRecord>[],
  reference: Date,
): WithId<IncomeRecord> | undefined {
  return openInstancesThisMonth(definitionId, incomes, reference)[0];
}

export type CurrentMonthState = 'open' | 'received' | 'skipped' | 'none';

// What this month holds for a recurring income, deciding what the edit form
// offers: pending payments can take the change ("apply to this month too"),
// a received one never changes, and a skipped one makes the change start next
// month. A weekly income with some payments received and some pending counts
// as open — the pending ones can still take the change.
export function currentMonthState(
  definitionId: string,
  incomes: readonly WithId<IncomeRecord>[],
  reference: Date,
): CurrentMonthState {
  if (openInstancesThisMonth(definitionId, incomes, reference).length > 0) return 'open';

  const thisMonth = incomes.filter((income) => {
    if (income.kind !== 'recurringInstance' || income.recurringIncomeId !== definitionId) {
      return false;
    }
    if (income.lifecycleState !== 'active') return false;
    const date = toDate(income.date);
    return (
      date.getFullYear() === reference.getFullYear() && date.getMonth() === reference.getMonth()
    );
  });
  if (thisMonth.some((income) => income.paid)) return 'received';
  if (thisMonth.some((income) => income.kind === 'recurringInstance' && income.skipped)) {
    return 'skipped';
  }
  return 'none';
}
