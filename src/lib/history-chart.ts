import { getCurrentCycleRange, isWithinCycle } from './cycle';
import type { PaymentRow } from './payments-dashboard';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { Category } from '@/types/firestore';

// One bar of the History chart (Historial redesign, §4.1). Totals are in
// the default currency (amountInDefaultCurrency). The label is left to the
// UI, which knows the language.
export type MonthlyPoint = {
  monthStart: Date;
  // The cycle in progress — its bar is still growing, so it's drawn
  // lighter and marked "*".
  isCurrent: boolean;
  expenseTotal: number;
  incomeTotal: number;
  net: number;
};

// The last `months` calendar cycles, oldest first (the chart's left-to-
// right order), ending with the current one. A row counts in the cycle its
// paidDate falls in — the same "when the money moved" rule as the Budget
// tab. Skipped and unpaid rows count nowhere: no money moved.
export function computeMonthlySeries(
  rows: PaymentRow[],
  months = 6,
  referenceDate: Date = new Date(),
): MonthlyPoint[] {
  const points: MonthlyPoint[] = [];
  for (let offset = months - 1; offset >= 0; offset--) {
    const cycle = getCurrentCycleRange(
      new Date(referenceDate.getFullYear(), referenceDate.getMonth() - offset, 1),
    );
    let expenseTotal = 0;
    let incomeTotal = 0;
    for (const row of rows) {
      if (!row.paid || row.skipped || !row.paidDate) continue;
      if (!isWithinCycle(row.paidDate, cycle)) continue;
      if (row.direction === 'income') {
        incomeTotal += row.amountInDefaultCurrency;
      } else {
        expenseTotal += row.amountInDefaultCurrency;
      }
    }
    points.push({
      monthStart: cycle.start,
      isCurrent: offset === 0,
      expenseTotal,
      incomeTotal,
      net: incomeTotal - expenseTotal,
    });
  }
  return points;
}

// The chart's budget line: the sum of today's monthly budgets across active
// expense categories. Deliberately a single constant, not a per-month
// series — category budgets keep no history of past values, and the info
// sheet says so (§4.1).
export function computeBudgetLine(categories: WithId<Category>[]): number {
  return categories
    .filter((category) => category.lifecycleState === 'active' && category.type !== 'income')
    .reduce((sum, category) => sum + (category.monthlyBudget ?? 0), 0);
}
