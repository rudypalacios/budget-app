import { getCurrentCycleRange, isWithinCycle } from './cycle';
import { valuesKeptForEstimate } from './estimate';
import type { PaymentRow } from './payments-dashboard';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { Category } from '@/types/firestore';

// Months the chart draws, the current one included.
export const CHART_MONTHS = 6;

// Closed months behind the suggested budget — the same 6-month window as the
// recurring-expense recommendation (FR-6a).
export const SUGGESTION_MONTHS = 6;

// One month's totals, in the default currency (amountInDefaultCurrency).
// Labels are left to the UI, which knows the language.
export type MonthTotals = {
  monthStart: Date;
  // The cycle in progress — its bars are still growing, so they're drawn
  // lighter, marked "*", and it never counts toward the suggestion.
  isCurrent: boolean;
  expenseTotal: number;
  incomeTotal: number;
};

// One group of bars on the History chart (historial-v3 mockup).
export type ChartMonth = MonthTotals & {
  // What was budgeted for the month. Category budgets keep no history yet,
  // so today this is the current total for every month (the info sheet says
  // so); a per-month budget history is planned as its own change.
  budget: number;
  // A closed month left out of the suggestion as an outlier (Tukey IQR).
  isOutlier: boolean;
};

export type SuggestedBudget = {
  // What a month really costs: robust average of what was spent per month.
  // null until there's at least one closed month with spending.
  amount: number | null;
  monthsUsed: number;
  monthsConsidered: number;
};

export type HistoryChart = {
  months: ChartMonth[];
  suggested: SuggestedBudget;
  currentBudget: number;
};

// The last `count` calendar cycles, oldest first, ending with the current
// one. A row counts in the cycle its paidDate falls in — the same "when the
// money moved" rule as the Budget tab. Skipped and unpaid rows count
// nowhere: no money moved.
export function computeMonthTotals(
  rows: PaymentRow[],
  count: number,
  referenceDate: Date = new Date(),
): MonthTotals[] {
  const months: MonthTotals[] = [];
  for (let offset = count - 1; offset >= 0; offset--) {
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
    months.push({ monthStart: cycle.start, isCurrent: offset === 0, expenseTotal, incomeTotal });
  }
  return months;
}

// Sum of today's monthly budgets across active expense categories.
export function computeCurrentBudget(categories: WithId<Category>[]): number {
  return categories
    .filter((category) => category.lifecycleState === 'active' && category.type !== 'income')
    .reduce((sum, category) => sum + (category.monthlyBudget ?? 0), 0);
}

// Everything the History chart shows. The suggestion is the app's standard
// estimate (robustAverage, Presupuesto D12) over total spending — recurring
// and one-time together — of the last SUGGESTION_MONTHS closed months, so a
// one-off spike (a repair, a trip) doesn't inflate it. Months with no
// spending at all are left out: they're months before the user started, not
// months that cost nothing, and would drag the average toward zero.
export function buildHistoryChart(
  rows: PaymentRow[],
  categories: WithId<Category>[],
  referenceDate: Date = new Date(),
): HistoryChart {
  const currentBudget = computeCurrentBudget(categories);
  const allMonths = computeMonthTotals(rows, SUGGESTION_MONTHS + 1, referenceDate);

  const closedWithSpending = allMonths.filter(
    (month) => !month.isCurrent && month.expenseTotal > 0,
  );
  const spending = closedWithSpending.map((month) => month.expenseTotal);
  const kept = valuesKeptForEstimate(spending);
  const amount =
    kept.length === 0 ? null : kept.reduce((sum, value) => sum + value, 0) / kept.length;

  const months = allMonths.slice(-CHART_MONTHS).map((month) => ({
    ...month,
    budget: currentBudget,
    isOutlier: !month.isCurrent && month.expenseTotal > 0 && !kept.includes(month.expenseTotal),
  }));

  return {
    months,
    suggested: { amount, monthsUsed: kept.length, monthsConsidered: spending.length },
    currentBudget,
  };
}
