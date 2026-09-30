import { buildHistoryChart, computeEffectiveBudget, computeMonthTotals } from './history-chart';
import { historyRow } from './history-test-fixtures';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { Category, OneTimeExpense, Timestamp } from '@/types/firestore';

const TODAY = new Date(2026, 8, 19);

const stamp = { toDate: () => new Date(2026, 0, 1) } as unknown as Timestamp;

function fakeTimestamp(date: Date): Timestamp {
  return {
    seconds: Math.floor(date.getTime() / 1000),
    nanoseconds: 0,
    toDate: () => date,
    toMillis: () => date.getTime(),
  };
}

// A paid expense record in `categoryId`, paid on the 10th of `month`
// (0-based) — the raw shape suggestCategoryBudget reads.
function paidExpense(categoryId: string, month: number, amount: number): WithId<OneTimeExpense> {
  const paidOn = fakeTimestamp(new Date(2026, month, 10));
  return {
    id: `rec-${categoryId}-${month}`,
    kind: 'oneTime',
    recurringExpenseId: null,
    name: 'Gasto',
    categoryId,
    date: paidOn,
    currency: 'GTQ',
    exchangeRateToDefault: 1,
    amountInDefaultCurrency: amount,
    rateSource: 'manual',
    budgetedAmount: null,
    budgetedCurrency: null,
    amount,
    paid: true,
    paidDate: paidOn,
    recurringGroupId: null,
    lifecycleState: 'active',
    trashedFromState: null,
    archivedAt: null,
    trashedAt: null,
    purgeAt: null,
    createdAt: paidOn,
    updatedAt: paidOn,
  };
}

function category(overrides: Partial<WithId<Category>>): WithId<Category> {
  return {
    id: 'cat',
    name: 'Servicios',
    type: 'expense',
    color: null,
    icon: null,
    order: 0,
    isSystemDefault: false,
    lifecycleState: 'active',
    monthlyBudget: null,
    createdAt: stamp,
    updatedAt: stamp,
    ...overrides,
  };
}

// One paid expense of `amount` on the 10th of the given month (0-based).
function spent(month: number, amount: number) {
  return historyRow({
    id: `exp-${month}-${amount}`,
    paidDate: new Date(2026, month, 10),
    amountInDefaultCurrency: amount,
  });
}

describe('computeMonthTotals', () => {
  it('returns the last N months oldest first, flagging only the current one', () => {
    const months = computeMonthTotals([], 6, TODAY);
    expect(months.map((month) => month.monthStart)).toEqual([
      new Date(2026, 3, 1),
      new Date(2026, 4, 1),
      new Date(2026, 5, 1),
      new Date(2026, 6, 1),
      new Date(2026, 7, 1),
      new Date(2026, 8, 1),
    ]);
    expect(months.map((month) => month.isCurrent)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
  });

  it('crosses a year boundary', () => {
    const months = computeMonthTotals([], 3, new Date(2027, 0, 5));
    expect(months.map((month) => month.monthStart)).toEqual([
      new Date(2026, 10, 1),
      new Date(2026, 11, 1),
      new Date(2027, 0, 1),
    ]);
  });

  it('sums by paidDate in the default currency, per direction', () => {
    const months = computeMonthTotals(
      [
        // Due in August, paid in September — counts in September.
        historyRow({
          date: new Date(2026, 7, 22),
          paidDate: new Date(2026, 8, 2),
          amountInDefaultCurrency: 250,
        }),
        historyRow({
          paidDate: new Date(2026, 8, 19),
          amount: 6.45,
          currency: 'USD',
          amountInDefaultCurrency: 50,
        }),
        historyRow({
          direction: 'income',
          paidDate: new Date(2026, 8, 15),
          amountInDefaultCurrency: 2328,
        }),
      ],
      6,
      TODAY,
    );
    expect(months[5]).toMatchObject({ expenseTotal: 300, incomeTotal: 2328 });
    expect(months[4]).toMatchObject({ expenseTotal: 0, incomeTotal: 0 });
  });

  it('leaves out skipped and unpaid rows', () => {
    const months = computeMonthTotals(
      [
        historyRow({ paid: false, paidDate: null, skipped: true, date: new Date(2026, 8, 5) }),
        historyRow({ paid: false, paidDate: null }),
      ],
      6,
      TODAY,
    );
    expect(months[5].expenseTotal).toBe(0);
  });
});

describe('computeEffectiveBudget', () => {
  it('sums the budgets set on active expense and both-type categories', () => {
    expect(
      computeEffectiveBudget(
        [
          category({ id: 'a', type: 'expense', monthlyBudget: 7000 }),
          category({ id: 'b', type: 'both', monthlyBudget: 800 }),
          category({ id: 'c', type: 'income', monthlyBudget: 5000 }),
          category({ id: 'd', lifecycleState: 'archived', monthlyBudget: 900 }),
        ],
        [],
        TODAY,
      ),
    ).toEqual({ fixed: 7800, estimated: 0, total: 7800, estimatedCategoryCount: 0 });
  });

  it('estimates a category without a budget from what it usually costs', () => {
    const food = [paidExpense('food', 6, 1400), paidExpense('food', 7, 1400)];
    expect(
      computeEffectiveBudget(
        [category({ id: 'rent', monthlyBudget: 7000 }), category({ id: 'food' })],
        food,
        TODAY,
      ),
    ).toEqual({ fixed: 7000, estimated: 1400, total: 8400, estimatedCategoryCount: 1 });
  });

  it('treats a budget of 0 as no budget (D1)', () => {
    const food = [paidExpense('food', 7, 500)];
    expect(
      computeEffectiveBudget([category({ id: 'food', monthlyBudget: 0 })], food, TODAY),
    ).toMatchObject({ fixed: 0, estimated: 500, estimatedCategoryCount: 1 });
  });

  it('adds nothing for a category with neither a budget nor spending history', () => {
    expect(computeEffectiveBudget([category({ id: 'new' })], [], TODAY)).toEqual({
      fixed: 0,
      estimated: 0,
      total: 0,
      estimatedCategoryCount: 0,
    });
  });
});

describe('buildHistoryChart', () => {
  // Mar–Aug closed (6 months), Sep current. June has a one-off repair.
  const sixClosedMonths = [
    spent(2, 18700),
    spent(3, 19240),
    spent(4, 18820),
    spent(5, 24650),
    spent(6, 19110),
    spent(7, 18960),
    spent(8, 12380),
  ];

  it('draws the last 6 months, each carrying today’s budget', () => {
    const chart = buildHistoryChart(
      sixClosedMonths,
      [category({ monthlyBudget: 18500 })],
      [],
      TODAY,
    );
    expect(chart.months).toHaveLength(6);
    expect(chart.months[0].monthStart).toEqual(new Date(2026, 3, 1));
    expect(chart.months.every((month) => month.budget === 18500)).toBe(true);
    expect(chart.budget.total).toBe(18500);
  });

  it('suggests the robust average of the 6 closed months, dropping the outlier', () => {
    const chart = buildHistoryChart(sixClosedMonths, [], [], TODAY);
    // (18700 + 19240 + 18820 + 19110 + 18960) / 5 — June's 24650 excluded,
    // the current month never counted.
    expect(chart.suggested).toEqual({ amount: 18966, monthsUsed: 5, monthsConsidered: 6 });
    expect(chart.months.find((month) => month.isOutlier)?.monthStart).toEqual(new Date(2026, 5, 1));
    expect(chart.months.filter((month) => month.isOutlier)).toHaveLength(1);
  });

  it('ignores months with no spending (before the user started)', () => {
    const chart = buildHistoryChart([spent(6, 1000), spent(7, 3000)], [], [], TODAY);
    expect(chart.suggested).toEqual({ amount: 2000, monthsUsed: 2, monthsConsidered: 2 });
    expect(chart.months.some((month) => month.isOutlier)).toBe(false);
  });

  it('has no suggestion until a closed month has spending', () => {
    const chart = buildHistoryChart([spent(8, 500)], [], [], TODAY);
    expect(chart.suggested).toEqual({ amount: null, monthsUsed: 0, monthsConsidered: 0 });
  });

  it('ignores income when suggesting', () => {
    const income = historyRow({
      direction: 'income',
      paidDate: new Date(2026, 7, 1),
      amountInDefaultCurrency: 99999,
    });
    expect(buildHistoryChart([spent(7, 100), income], [], [], TODAY).suggested.amount).toBe(100);
  });
});
