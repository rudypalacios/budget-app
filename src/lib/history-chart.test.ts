import { computeBudgetLine, computeMonthlySeries } from './history-chart';
import { historyRow } from './history-test-fixtures';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { Category, Timestamp } from '@/types/firestore';

const TODAY = new Date(2026, 8, 19);

describe('computeMonthlySeries', () => {
  it('returns the last 6 months oldest first, flagging only the current one', () => {
    const series = computeMonthlySeries([], 6, TODAY);
    expect(series.map((point) => point.monthStart)).toEqual([
      new Date(2026, 3, 1),
      new Date(2026, 4, 1),
      new Date(2026, 5, 1),
      new Date(2026, 6, 1),
      new Date(2026, 7, 1),
      new Date(2026, 8, 1),
    ]);
    expect(series.map((point) => point.isCurrent)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
  });

  it('crosses a year boundary', () => {
    const series = computeMonthlySeries([], 3, new Date(2027, 0, 5));
    expect(series.map((point) => point.monthStart)).toEqual([
      new Date(2026, 10, 1),
      new Date(2026, 11, 1),
      new Date(2027, 0, 1),
    ]);
  });

  it('sums by paidDate in the default currency, per direction, with net', () => {
    const series = computeMonthlySeries(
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
    const september = series[5];
    const august = series[4];
    expect(september).toMatchObject({ expenseTotal: 300, incomeTotal: 2328, net: 2028 });
    expect(august).toMatchObject({ expenseTotal: 0, incomeTotal: 0, net: 0 });
  });

  it('leaves out skipped and unpaid rows', () => {
    const series = computeMonthlySeries(
      [
        historyRow({ paid: false, paidDate: null, skipped: true, date: new Date(2026, 8, 5) }),
        historyRow({ paid: false, paidDate: null }),
      ],
      6,
      TODAY,
    );
    expect(series[5].expenseTotal).toBe(0);
  });

  it('ignores payments older than the window', () => {
    const series = computeMonthlySeries(
      [historyRow({ paidDate: new Date(2026, 2, 31) })],
      6,
      TODAY,
    );
    expect(series.every((point) => point.expenseTotal === 0)).toBe(true);
  });
});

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

describe('computeBudgetLine', () => {
  it('sums today’s budgets of active expense and both-type categories', () => {
    expect(
      computeBudgetLine([
        category({ id: 'a', type: 'expense', monthlyBudget: 7000 }),
        category({ id: 'b', type: 'both', monthlyBudget: 800 }),
        category({ id: 'c', type: 'income', monthlyBudget: 5000 }),
        category({ id: 'd', lifecycleState: 'archived', monthlyBudget: 900 }),
        category({ id: 'e', monthlyBudget: null }),
      ]),
    ).toBe(7800);
  });

  it('is 0 with no budgets set', () => {
    expect(computeBudgetLine([])).toBe(0);
  });
});
