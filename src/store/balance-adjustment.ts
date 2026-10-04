import type { Adjustment, LastAdjustment } from '@/lib/balance-adjustment';
import { ensureAdjustmentCategory } from './categories';
import { getDefaultCurrency } from './default-currency';
import { addExpense, restoreExpense, trashExpense, updateExpense } from './expenses';
import { addIncome, restoreIncome, trashIncome, updateIncome } from './incomes';

export type SaveAdjustmentInput = {
  adjustment: Adjustment;
  // Translated by the caller (the store has no i18n): the name of the hidden
  // category and of the record created inside it.
  categoryName: string;
  recordName: string;
  onError: (error: unknown) => void;
};

// Makes the Overall balance match the real one by recording the difference as
// an already-paid expense (money that left unrecorded) or income. Not awaited,
// like every write behind a sheet: Firestore resolves only on server ack,
// which never comes offline, while the local cache already shows the result.
// A real rejection arrives through `onError`.
export function saveBalanceAdjustment({
  adjustment,
  categoryName,
  recordName,
  onError,
}: SaveAdjustmentInput) {
  if (adjustment.direction === 'none') return;

  const categoryId = ensureAdjustmentCategory(categoryName, onError);
  // An adjustment is always in the default currency, so the rate is 1.
  const record = {
    name: recordName,
    categoryId,
    amount: adjustment.amount,
    currency: getDefaultCurrency(),
    exchangeRateToDefault: 1,
    rateSource: 'manual' as const,
    date: new Date(),
    paid: true,
  };
  const write = adjustment.direction === 'expense' ? addExpense(record) : addIncome(record);
  write.catch(onError);
}

// Only the amount changes: the direction can't, because an expense and an
// income live in different collections — flipping one means deleting it and
// saving a new adjustment.
export function editBalanceAdjustment(last: LastAdjustment, amount: number) {
  return last.kind === 'expense'
    ? updateExpense(last.record.id, { amount })
    : updateIncome(last.record.id, { amount });
}

// Deleting goes to the Trash like any other record, so it can be undone.
export function deleteBalanceAdjustment(last: LastAdjustment) {
  return last.kind === 'expense' ? trashExpense(last.record.id) : trashIncome(last.record.id);
}

export function undoDeleteBalanceAdjustment(last: LastAdjustment) {
  return last.kind === 'expense' ? restoreExpense(last.record.id) : restoreIncome(last.record.id);
}
