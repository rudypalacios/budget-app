import {
  archiveExpense,
  editExpense,
  restoreExpense,
  setExpensePaid,
  setExpenseSkipped,
  settleExpense,
  trashExpense,
  unarchiveExpense,
} from './expenses';
import {
  archiveIncome,
  editIncome,
  restoreIncome,
  setIncomeReceived,
  setIncomeSkipped,
  settleIncome,
  trashIncome,
  unarchiveIncome,
} from './incomes';
import type { RowEdit } from '@/lib/panel-edit';
import type { Settlement } from '@/lib/payment-confirmation';
import type { PaymentRow } from '@/lib/payments-dashboard';

// The Panel mixes expense and income rows, but every write lives in the
// expenses or incomes store. These pick the right one from the row's
// direction, so screens don't repeat the same if/else for each action.
// Kept in store/ (like lifecycle-actions.ts) since it calls other stores.
// Each returns the store call's own result unchanged: trash/restore still
// throw synchronously for a missing row, and nothing is awaited or caught
// here, so callers keep deciding how to handle a rejection.
//
// Archive/trash act on the one record only (FR-4a/4b, data-model.md §7): a
// recurring instance is never cascaded to or from its definition, and a
// group member is archived on its own, since a group holds no state.
type RowRef = Pick<PaymentRow, 'id' | 'direction'>;

export function setRowPaid(row: RowRef, paid: boolean) {
  return row.direction === 'expense'
    ? setExpensePaid(row.id, paid)
    : setIncomeReceived(row.id, paid);
}

export function setRowSkipped(row: RowRef, skipped: boolean) {
  return row.direction === 'expense'
    ? setExpenseSkipped(row.id, skipped)
    : setIncomeSkipped(row.id, skipped);
}

export function settleRow(row: RowRef, settlement: Settlement) {
  return row.direction === 'expense'
    ? settleExpense(row.id, settlement)
    : settleIncome(row.id, settlement);
}

export function saveRowEdit(row: RowRef, edit: RowEdit) {
  return row.direction === 'expense' ? editExpense(row.id, edit) : editIncome(row.id, edit);
}

export function archiveRow(row: RowRef) {
  return row.direction === 'expense' ? archiveExpense(row.id) : archiveIncome(row.id);
}

export function unarchiveRow(row: RowRef) {
  return row.direction === 'expense' ? unarchiveExpense(row.id) : unarchiveIncome(row.id);
}

export function trashRow(row: RowRef) {
  return row.direction === 'expense' ? trashExpense(row.id) : trashIncome(row.id);
}

export function restoreRow(row: RowRef) {
  return row.direction === 'expense' ? restoreExpense(row.id) : restoreIncome(row.id);
}
