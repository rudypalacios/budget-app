import { roundMoney } from '@/lib/money';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { CurrencyCode, ExpenseRecord, IncomeRecord } from '@/types/firestore';

// Fixed document id of the hidden adjustment category, so creating it twice
// (two devices, a double tap) writes the same document instead of two.
export const ADJUSTMENT_CATEGORY_ID = 'balance-adjustment';

export type AdjustmentDirection = 'expense' | 'income' | 'none';

export type Adjustment = {
  direction: AdjustmentDirection;
  // Always >= 0; the direction carries the sign.
  amount: number;
};

// What it takes to make the app's Overall balance equal the real account
// balance. The app is short of money it never recorded as spent (real below
// app) -> an expense; it is short of income it never recorded -> an income.
// Rounded in the default currency so float noise (e.g. 0.1 + 0.2) never
// produces a one-cent phantom adjustment.
export function computeAdjustment(
  realBalance: number,
  appBalance: number,
  currency: CurrencyCode,
): Adjustment {
  const difference = roundMoney(realBalance - appBalance, currency);
  if (difference === 0) return { direction: 'none', amount: 0 };
  return difference < 0
    ? { direction: 'expense', amount: -difference }
    : { direction: 'income', amount: difference };
}

export type LastAdjustment =
  | { kind: 'expense'; record: WithId<ExpenseRecord> }
  | { kind: 'income'; record: WithId<IncomeRecord> };

// The most recent active adjustment, found by its category rather than by a
// flag on the record — the category is the single marker (data-model.md §4).
// Ordered by paidDate, which is set on the client at write time, unlike
// createdAt, which can still be unresolved on a write that hasn't synced yet.
export function findLastAdjustment(
  adjustmentCategoryId: string | undefined,
  expenses: WithId<ExpenseRecord>[],
  incomes: WithId<IncomeRecord>[],
): LastAdjustment | null {
  if (!adjustmentCategoryId) return null;

  const candidates: LastAdjustment[] = [
    ...expenses
      .filter((e) => e.categoryId === adjustmentCategoryId && e.lifecycleState === 'active')
      .map((record) => ({ kind: 'expense' as const, record })),
    ...incomes
      .filter((i) => i.categoryId === adjustmentCategoryId && i.lifecycleState === 'active')
      .map((record) => ({ kind: 'income' as const, record })),
  ];

  const settledAt = (candidate: LastAdjustment) => candidate.record.paidDate?.toMillis() ?? 0;
  return candidates.reduce<LastAdjustment | null>(
    (latest, candidate) =>
      latest && settledAt(latest) >= settledAt(candidate) ? latest : candidate,
    null,
  );
}

// How the Overall balance moves when an existing adjustment changes from
// `previousAmount` to `nextAmount` (both unsigned, same direction).
export function balanceAfterEdit(
  currentBalance: number,
  kind: LastAdjustment['kind'],
  previousAmount: number,
  nextAmount: number,
  currency: CurrencyCode,
): number {
  const change = nextAmount - previousAmount;
  return roundMoney(currentBalance + (kind === 'income' ? change : -change), currency);
}
