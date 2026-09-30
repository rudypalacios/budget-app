import { buildHistoryChart, computeCurrentBudget, computeMonthTotals } from './history-chart';
import { historyRow } from './history-test-fixtures';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { Category, Timestamp } from '@/types/firestore';

const TODAY = new Date(2026, 8, 19);

const stamp = { toDate: () => new Date(2026, 0, 1) } as unknown as Timestamp;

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

describe('computeCurrentBudget', () => {
  it('sums today’s budgets of active expense and both-type categories', () => {
    expect(
      computeCurrentBudget([
        category({ id: 'a', type: 'expense', monthlyBudget: 7000 }),
        category({ id: 'b', type: 'both', monthlyBudget: 800 }),
        category({ id: 'c', type: 'income', monthlyBudget: 5000 }),
        category({ id: 'd', lifecycleState: 'archived', monthlyBudget: 900 }),
        category({ id: 'e', monthlyBudget: null }),
      ]),
    ).toBe(7800);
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
    const chart = buildHistoryChart(sixClosedMonths, [category({ monthlyBudget: 18500 })], TODAY);
    expect(chart.months).toHaveLength(6);
    expect(chart.months[0].monthStart).toEqual(new Date(2026, 3, 1));
    expect(chart.months.every((month) => month.budget === 18500)).toBe(true);
    expect(chart.currentBudget).toBe(18500);
  });

  it('suggests the robust average of the 6 closed months, dropping the outlier', () => {
    const chart = buildHistoryChart(sixClosedMonths, [], TODAY);
    // (18700 + 19240 + 18820 + 19110 + 18960) / 5 — June's 24650 excluded,
    // the current month never counted.
    expect(chart.suggested).toEqual({ amount: 18966, monthsUsed: 5, monthsConsidered: 6 });
    expect(chart.months.find((month) => month.isOutlier)?.monthStart).toEqual(new Date(2026, 5, 1));
    expect(chart.months.filter((month) => month.isOutlier)).toHaveLength(1);
  });

  it('ignores months with no spending (before the user started)', () => {
    const chart = buildHistoryChart([spent(6, 1000), spent(7, 3000)], [], TODAY);
    expect(chart.suggested).toEqual({ amount: 2000, monthsUsed: 2, monthsConsidered: 2 });
    expect(chart.months.some((month) => month.isOutlier)).toBe(false);
  });

  it('has no suggestion until a closed month has spending', () => {
    const chart = buildHistoryChart([spent(8, 500)], [], TODAY);
    expect(chart.suggested).toEqual({ amount: null, monthsUsed: 0, monthsConsidered: 0 });
  });

  it('ignores income when suggesting', () => {
    const income = historyRow({
      direction: 'income',
      paidDate: new Date(2026, 7, 1),
      amountInDefaultCurrency: 99999,
    });
    expect(buildHistoryChart([spent(7, 100), income], [], TODAY).suggested.amount).toBe(100);
  });
});
