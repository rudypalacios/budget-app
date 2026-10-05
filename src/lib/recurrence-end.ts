import { computeIncomeOccurrenceDates } from '@/store/recurring-schedule';
import { toTimestamp } from '@/lib/timestamp';
import type { RecurrenceEnd, RecurringIncome } from '@/types/firestore';

// The same end rule as RecurrenceEnd in src/types/firestore.ts, but with plain
// Dates — what the schedule math and the forms work with.
export type RecurrenceEndDates =
  { type: 'lastMonth'; lastMonth: Date } | { type: 'count'; count: number; from: Date };

type Schedule = {
  frequency: RecurringIncome['frequency'];
  startDate: Date;
  dayOfMonth: number | null;
  anchorDate: Date | null;
};

export function recurrenceEndFromStored(
  end: RecurrenceEnd | null | undefined,
): RecurrenceEndDates | null {
  if (!end) return null;
  return end.type === 'lastMonth'
    ? { type: 'lastMonth', lastMonth: end.lastMonth.toDate() }
    : { type: 'count', count: end.count, from: end.from.toDate() };
}

// The reverse: the form's dates → the stored Timestamps (and null, never
// undefined — Firestore refuses to write undefined).
export function toStoredRecurrenceEnd(
  end: RecurrenceEndDates | null | undefined,
): RecurrenceEnd | null {
  if (!end) return null;
  return end.type === 'lastMonth'
    ? { type: 'lastMonth', lastMonth: toTimestamp(end.lastMonth) }
    : { type: 'count', count: end.count, from: toTimestamp(end.from) };
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

// Where a "N payments" count starts for a definition whose payments begin at
// `firstDate`. A monthly payment belongs to its whole month — the generator
// creates this month's even when its day has already passed — so counting
// starts at the month's first day; weekly/biweekly count from that day.
export function countStartFor(frequency: RecurringIncome['frequency'], firstDate: Date): Date {
  return frequency === 'monthly' ? startOfMonth(firstDate) : startOfDay(firstDate);
}

function scheduledDates(schedule: Schedule, through: Date): Date[] {
  return computeIncomeOccurrenceDates(schedule, null, through);
}

// The date of a count-limited definition's last payment — the Nth payment on
// the schedule from `from`. Null when the schedule can't reach N payments
// (cannot happen for a valid count ≥ 1; kept so callers never loop forever).
function lastCountedDate(
  schedule: Schedule,
  end: Extract<RecurrenceEndDates, { type: 'count' }>,
): Date | null {
  // Far enough ahead to hold N payments for any frequency: N months covers a
  // monthly one, and a weekly/biweekly one needs at most N × 14 days.
  const through = addDays(end.from, end.count * 31 + 31);
  const counted = scheduledDates(schedule, through).filter((date) => date >= end.from);
  return counted[end.count - 1] ?? null;
}

// Keeps only the payments a definition may still generate under its end
// rule, so generation never writes one past the end.
export function applyRecurrenceEnd(
  dates: readonly Date[],
  schedule: Schedule,
  end: RecurrenceEndDates | null,
): Date[] {
  if (!end) return [...dates];

  if (end.type === 'lastMonth') {
    const firstDayAfter = new Date(end.lastMonth.getFullYear(), end.lastMonth.getMonth() + 1, 1);
    return dates.filter((date) => date < firstDayAfter);
  }

  const last = lastCountedDate(schedule, end);
  return last ? dates.filter((date) => date <= last) : [...dates];
}

// How many payments are still to come, for "N payments left" — the count
// minus the payments already generated as of `now`. Only meaningful for a
// count-limited end.
export function paymentsLeft(
  schedule: Schedule,
  end: Extract<RecurrenceEndDates, { type: 'count' }>,
  now: Date,
): number {
  const generated = scheduledDates(schedule, now).filter((date) => date >= end.from).length;
  return Math.max(0, end.count - generated);
}

// Whether the definition has produced its last payment as of `now` and should
// be archived: a last-month end once that month is over, a count once all N
// payments have been generated.
export function hasRecurrenceEnded(
  schedule: Schedule,
  end: RecurrenceEndDates | null,
  now: Date,
): boolean {
  if (!end) return false;
  if (end.type === 'lastMonth') {
    return startOfMonth(now) > startOfMonth(end.lastMonth);
  }
  return paymentsLeft(schedule, end, now) === 0;
}
