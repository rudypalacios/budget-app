import { buildRecurrenceEnd, type RecurrenceEndKind } from '@/lib/income-form';
import {
  countStartFor,
  paymentsLeft,
  recurrenceEndFromStored,
  type RecurrenceEndDates,
} from '@/lib/recurrence-end';
import type { RecurringExpense } from '@/types/firestore';

// The "rules" part of a recurring expense's form (Gastos redesign): fixed
// amount, statement remainder and when it ends. Shared by the create form
// (ExpenseForm's recurring branch) and the edit form (RecurringExpenseForm),
// which both render the same fields — kept here as plain functions so the
// rules are tested apart from either screen.

export type RecurringRulesValues = {
  fixedAmount: boolean;
  isStatementRemainder: boolean;
  endType: RecurrenceEndKind;
  endCount: string;
  endMonth: Date | null;
};

export const BLANK_RECURRING_RULES: RecurringRulesValues = {
  fixedAmount: false,
  isStatementRemainder: false,
  endType: 'never',
  endCount: '',
  endMonth: null,
};

export type RecurringRulesError =
  'countInvalid' | 'endMonthInvalid' | 'endBeforeStart' | 'remainderNeedsGroup' | 'remainderTaken';

function monthIndex(date: Date): number {
  return date.getFullYear() * 12 + date.getMonth();
}

// Checked in the order the fields appear. `takenBy` is the name of the
// group's current remainder when it is someone else's — a group has only one.
export function validateRecurringRules(
  values: RecurringRulesValues,
  context: { groupId: string | null; takenBy: string | null; now: Date },
): RecurringRulesError | null {
  if (values.endType === 'count') {
    const count = Number(values.endCount);
    if (values.endCount.trim() === '' || !Number.isInteger(count) || count < 1) {
      return 'countInvalid';
    }
  }

  if (values.endType === 'lastMonth') {
    if (!values.endMonth) return 'endMonthInvalid';
    if (monthIndex(values.endMonth) < monthIndex(context.now)) return 'endBeforeStart';
  }

  if (values.isStatementRemainder) {
    if (!context.groupId) return 'remainderNeedsGroup';
    if (context.takenBy) return 'remainderTaken';
  }

  return null;
}

// A monthly expense's payment schedule, in the shape the shared
// recurrence-end math takes (it was written for income, which also has
// weekly/biweekly).
export function expenseSchedule(definition: Pick<RecurringExpense, 'dueDay' | 'startDate'>) {
  return {
    frequency: 'monthly' as const,
    startDate: definition.startDate.toDate(),
    dayOfMonth: definition.dueDay,
    anchorDate: null,
  };
}

// What the edit form opens with. For a count it shows how many payments are
// left, not the total the definition was created with.
export function rulesFromDefinition(
  definition: Pick<
    RecurringExpense,
    'dueDay' | 'startDate' | 'fixedAmount' | 'isStatementRemainder' | 'recurrenceEnd'
  >,
  now: Date,
): RecurringRulesValues {
  const end = recurrenceEndFromStored(definition.recurrenceEnd);
  return {
    fixedAmount: definition.fixedAmount ?? false,
    isStatementRemainder: definition.isStatementRemainder ?? false,
    endType: end?.type ?? 'never',
    endCount:
      end?.type === 'count' ? String(paymentsLeft(expenseSchedule(definition), end, now)) : '',
    endMonth: end?.type === 'lastMonth' ? end.lastMonth : null,
  };
}

// The end rule to store for a new definition: an N-payment count starts at
// the month it first pays.
export function endForNewDefinition(
  values: RecurringRulesValues,
  startDate: Date,
): RecurrenceEndDates | null {
  return buildRecurrenceEnd(values, countStartFor('monthly', startDate));
}

// The end rule to store after an edit. Leaving "payments left" as it was
// keeps the stored count, whose start doesn't move just because something
// else was edited; a newly typed count starts next month (this month's
// payment is already generated — applying changes to it is a separate step).
export function endForEditedDefinition(
  values: RecurringRulesValues,
  storedEnd: RecurrenceEndDates | null,
  initialEndCount: string,
  now: Date,
): RecurrenceEndDates | null {
  const countUntouched =
    values.endType === 'count' &&
    storedEnd?.type === 'count' &&
    values.endCount === initialEndCount;
  if (countUntouched) return storedEnd;
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return buildRecurrenceEnd(values, countStartFor('monthly', nextMonth));
}

// What a recurring expense's row says about its end: the month it stops, or
// how many payments are left (1 = the last one). Null when it never ends.
export type EndSummary = { type: 'lastMonth'; month: Date } | { type: 'paymentsLeft'; count: number };

export function summarizeRecurrenceEnd(
  definition: Pick<RecurringExpense, 'dueDay' | 'startDate' | 'recurrenceEnd'>,
  now: Date,
): EndSummary | null {
  const end = recurrenceEndFromStored(definition.recurrenceEnd);
  if (!end) return null;
  if (end.type === 'lastMonth') return { type: 'lastMonth', month: end.lastMonth };
  return { type: 'paymentsLeft', count: paymentsLeft(expenseSchedule(definition), end, now) };
}
