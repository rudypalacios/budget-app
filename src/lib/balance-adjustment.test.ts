import { balanceAfterEdit, computeAdjustment, findLastAdjustment } from './balance-adjustment';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { ExpenseRecord, IncomeRecord } from '@/types/firestore';

const CATEGORY = 'balance-adjustment';

function record(
  id: string,
  categoryId: string,
  paidAtMs: number | null,
  lifecycleState: 'active' | 'trashed' = 'active',
) {
  return {
    id,
    categoryId,
    lifecycleState,
    paidDate: paidAtMs === null ? null : { toMillis: () => paidAtMs },
  } as unknown as WithId<ExpenseRecord> & WithId<IncomeRecord>;
}

describe('computeAdjustment', () => {
  it('is an expense when the real balance is below the app balance', () => {
    expect(computeAdjustment(2150, 2400, 'GTQ')).toEqual({ direction: 'expense', amount: 250 });
  });

  it('is an income when the real balance is above the app balance', () => {
    expect(computeAdjustment(2500, 2400, 'GTQ')).toEqual({ direction: 'income', amount: 100 });
  });

  it('is nothing when both agree', () => {
    expect(computeAdjustment(2400, 2400, 'GTQ')).toEqual({ direction: 'none', amount: 0 });
  });

  it('ignores float noise below the currency precision', () => {
    expect(computeAdjustment(0.3, 0.1 + 0.2, 'GTQ')).toEqual({ direction: 'none', amount: 0 });
  });

  it('works when the app balance is negative', () => {
    expect(computeAdjustment(100, -7853.26, 'GTQ')).toEqual({
      direction: 'income',
      amount: 7953.26,
    });
  });
});

describe('findLastAdjustment', () => {
  it('returns null without a category id', () => {
    expect(findLastAdjustment(undefined, [record('e1', CATEGORY, 1)], [])).toBeNull();
  });

  it('ignores records of other categories and trashed ones', () => {
    const expenses = [record('other', 'food', 5), record('gone', CATEGORY, 9, 'trashed')];
    expect(findLastAdjustment(CATEGORY, expenses, [])).toBeNull();
  });

  it('picks the most recent across expenses and incomes', () => {
    const expenses = [record('old', CATEGORY, 1), record('new-expense', CATEGORY, 5)];
    const incomes = [record('newest-income', CATEGORY, 8)];
    const last = findLastAdjustment(CATEGORY, expenses, incomes);
    expect(last?.kind).toBe('income');
    expect(last?.record.id).toBe('newest-income');
  });

  it('treats a missing paidDate as the oldest', () => {
    const expenses = [record('unsettled', CATEGORY, null), record('settled', CATEGORY, 3)];
    expect(findLastAdjustment(CATEGORY, expenses, [])?.record.id).toBe('settled');
  });
});

describe('balanceAfterEdit', () => {
  it('a bigger expense adjustment lowers the balance', () => {
    expect(balanceAfterEdit(2150, 'expense', 250, 300, 'GTQ')).toBe(2100);
  });

  it('a smaller expense adjustment raises the balance', () => {
    expect(balanceAfterEdit(2150, 'expense', 250, 200, 'GTQ')).toBe(2200);
  });

  it('a bigger income adjustment raises the balance', () => {
    expect(balanceAfterEdit(2150, 'income', 100, 150, 'GTQ')).toBe(2200);
  });
});
