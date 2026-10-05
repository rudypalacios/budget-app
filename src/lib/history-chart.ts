import { getCurrentCycleRange, isWithinCycle } from './cycle';
import { normalizeMonthlyBudget, suggestCategoryBudget } from './budget-status';
import { valuesKeptForEstimate } from './estimate';
import type { PaymentRow } from './payments-dashboard';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { Category, ExpenseRecord } from '@/types/firestore';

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
  // What was budgeted for the month (EffectiveBudget.total). Category
  // budgets keep no history yet, so today this is the current total for
  // every month (the info sheet says so); a per-month budget history is
  // planned as its own change.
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
  budget: EffectiveBudget;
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

export type EffectiveBudget = {
  // Budgets the user set (Category.monthlyBudget).
  fixed: number;
  // For expense categories without a budget: what each costs in a normal
  // month (the Budget tab's suggestion, D10), so the chart never compares
  // spending against Q 0 just because a budget wasn't set.
  estimated: number;
  total: number;
  // Categories that have spending but no budget — the ones counted in
  // `estimated`. Drives the "set a budget for them" hint.
  estimatedCategoryCount: number;
};

// What a month is budgeted at: each active expense category's own budget
// when it has one, otherwise its suggested budget. Without the fallback, a
// user who logs every expense but sets no budgets would get nothing to
// compare against — and one who sets some would see the unbudgeted
// categories' spending in the bars but not in the budget. A category with
// neither a budget nor any spending history adds nothing.
export function computeEffectiveBudget(
  categories: WithId<Category>[],
  expenses: ExpenseRecord[],
  referenceDate: Date = new Date(),
): EffectiveBudget {
  let fixed = 0;
  let estimated = 0;
  let estimatedCategoryCount = 0;
  for (const category of categories) {
    if (category.lifecycleState !== 'active' || category.type === 'income') continue;
    const budget = normalizeMonthlyBudget(category.monthlyBudget);
    if (budget !== null) {
      fixed += budget;
      continue;
    }
    const suggestion = suggestCategoryBudget(expenses, category.id, referenceDate);
    if (suggestion !== null) {
      estimated += suggestion;
      estimatedCategoryCount += 1;
    }
  }
  return { fixed, estimated, total: fixed + estimated, estimatedCategoryCount };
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
  expenses: ExpenseRecord[],
  referenceDate: Date = new Date(),
): HistoryChart {
  const budget = computeEffectiveBudget(categories, expenses, referenceDate);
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
    budget: budget.total,
    isOutlier: !month.isCurrent && month.expenseTotal > 0 && !kept.includes(month.expenseTotal),
  }));

  return {
    months,
    suggested: { amount, monthsUsed: kept.length, monthsConsidered: spending.length },
    budget,
  };
}
