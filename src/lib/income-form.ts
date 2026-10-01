import { parseAmountInput } from '@/lib/currency-input';
import { countStartFor, type RecurrenceEndDates } from '@/lib/recurrence-end';
import type { RecurringIncomeFrequency } from '@/types/firestore';

export type RecurrenceEndKind = 'never' | 'count' | 'lastMonth';
export type IncomeStart = 'thisMonth' | 'nextMonth';

// What the recurring-income form edits, as typed (strings for numeric
// fields, like every other form in the app).
export type RecurringIncomeFormInput = {
  name: string;
  categoryId: string;
  amount: string;
  frequency: RecurringIncomeFrequency;
  dayOfMonth: string;
  anchorDate: Date | null;
  endType: RecurrenceEndKind;
  endCount: string;
  endMonth: Date | null;
  start: IncomeStart;
};

export type RecurringIncomeFormError =
  | 'nameRequired'
  | 'categoryRequired'
  | 'amountInvalid'
  | 'dayInvalid'
  | 'anchorInvalid'
  | 'countInvalid'
  | 'endMonthInvalid'
  | 'endBeforeStart';

function monthIndex(date: Date): number {
  return date.getFullYear() * 12 + date.getMonth();
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

// The first day a new recurring income may pay: today for "this month", the
// first of next month for "next month".
export function startDateFor(start: IncomeStart, now: Date): Date {
  return start === 'thisMonth'
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
    : new Date(now.getFullYear(), now.getMonth() + 1, 1);
}

// Checked on Save, in the order the fields appear. `isNew` adds the "starts"
// choice to the end-month check. `initialEndCount` is the "payments left"
// value the edit form opened with: a definition on its last payment shows 1,
// and saving some other change must not be blocked by the "2 or more" rule
// meant for a count the user types.
export function validateRecurringIncomeForm(
  input: RecurringIncomeFormInput,
  options: { isNew: boolean; now: Date; initialEndCount?: string },
): RecurringIncomeFormError | null {
  if (!input.name.trim()) return 'nameRequired';
  if (!input.categoryId) return 'categoryRequired';

  const amount = parseAmountInput(input.amount);
  if (!Number.isFinite(amount) || !(amount > 0)) return 'amountInvalid';

  if (input.frequency === 'monthly') {
    const day = Number(input.dayOfMonth);
    if (input.dayOfMonth.trim() === '' || !Number.isInteger(day) || day < 1 || day > 31) {
      return 'dayInvalid';
    }
  } else if (!input.anchorDate) {
    return 'anchorInvalid';
  }

  if (input.endType === 'count') {
    const count = Number(input.endCount);
    const unchanged =
      options.initialEndCount !== undefined && input.endCount === options.initialEndCount;
    // 1 payment is just a one-time income, so a typed count starts at 2.
    if (!unchanged && (input.endCount.trim() === '' || !Number.isInteger(count) || count < 2)) {
      return 'countInvalid';
    }
  }

  if (input.endType === 'lastMonth') {
    if (!input.endMonth) return 'endMonthInvalid';
    const firstMonth = options.isNew
      ? monthIndex(startDateFor(input.start, options.now))
      : monthIndex(options.now);
    if (monthIndex(input.endMonth) < firstMonth) return 'endBeforeStart';
  }

  return null;
}

// The end rule to store for what the form says. `countFrom` is where an N-
// payment count starts (see countStartFor); only used for a count.
export function buildRecurrenceEnd(
  input: Pick<RecurringIncomeFormInput, 'endType' | 'endCount' | 'endMonth'>,
  countFrom: Date,
): RecurrenceEndDates | null {
  if (input.endType === 'count') {
    return { type: 'count', count: Number(input.endCount), from: countFrom };
  }
  if (input.endType === 'lastMonth' && input.endMonth) {
    return { type: 'lastMonth', lastMonth: startOfMonth(input.endMonth) };
  }
  return null;
}

// Where a new definition's count starts, from when it first pays.
export function newDefinitionCountStart(
  frequency: RecurringIncomeFrequency,
  start: IncomeStart,
  now: Date,
): Date {
  return countStartFor(frequency, startDateFor(start, now));
}

// Whether an edit changes something that affects payments — what decides if
// the "saved" message talks about this month or next.
export function changesPayments(
  before: {
    amount: number;
    currency: string;
    frequency: string;
    dayOfMonth: number | null;
    anchorTime: number | null;
  },
  after: typeof before,
): boolean {
  return (
    before.amount !== after.amount ||
    before.currency !== after.currency ||
    before.frequency !== after.frequency ||
    before.dayOfMonth !== after.dayOfMonth ||
    before.anchorTime !== after.anchorTime
  );
}
