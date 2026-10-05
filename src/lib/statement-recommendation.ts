import { roundMoney } from '@/lib/money';

// Budget recommendation for a statement remainder (Panel redesign, fase 3a
// decision; .claude/design/pages/05-panel.md §17). A remainder's amount is
// derived from the statement total the user typed (`statementTotal`), so what
// can drift is that total, not any single payment. The evidence is what the
// group really cost each month: the sum of everything paid in the group
// (members and the remainder itself) — the card's real statement.
//
// The result feeds computeBudgetRecommendation unchanged: one figure per
// month in place of one per paid instance, same robust average and the same
// drift threshold (10 % and more than Q20) as every recurring bill.

export const GROUP_MONTHS_WINDOW = 6;

export type GroupPayment = {
  paidDate: Date;
  amountInDefaultCurrency: number;
};

function monthKey(date: Date): number {
  return date.getFullYear() * 12 + date.getMonth();
}

// Monthly totals of the last `GROUP_MONTHS_WINDOW` *closed* months that had any
// payment, newest first. The current month is left out: it is still being
// paid, and counting its partial total would drag the average down. Months
// with no payment at all are skipped rather than counted as zero, so a group
// that was idle (or did not exist yet) doesn't pull the figure toward 0.
export function monthlyGroupTotals(
  payments: readonly GroupPayment[],
  now: Date,
  defaultCurrency: string,
): number[] {
  const currentMonth = monthKey(now);
  const totals = new Map<number, number>();
  for (const payment of payments) {
    const key = monthKey(payment.paidDate);
    if (key >= currentMonth) continue;
    totals.set(key, (totals.get(key) ?? 0) + payment.amountInDefaultCurrency);
  }
  return [...totals.entries()]
    .sort(([a], [b]) => b - a)
    .slice(0, GROUP_MONTHS_WINDOW)
    .map(([, total]) => roundMoney(total, defaultCurrency));
}
