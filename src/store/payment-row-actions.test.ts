// Each Panel action must reach the store of the row's own direction, and
// never the other one: an expense id sent to the incomes store would update
// a missing document (or the wrong one).
/* eslint-disable import/first */
const mockCalls: { store: string; action: string; args: unknown[] }[] = [];

// jest.mock factories are hoisted above this file's code: mockAction (a
// hoisted function declaration) is safe to call there, and mockCalls is only
// read later, when an action actually runs.
function mockAction(store: string, action: string) {
  return (...args: unknown[]) => {
    mockCalls.push({ store, action, args });
    return Promise.resolve();
  };
}

jest.mock('./expenses', () => ({
  setExpensePaid: mockAction('expenses', 'paid'),
  setExpenseSkipped: mockAction('expenses', 'skipped'),
  settleExpense: mockAction('expenses', 'settle'),
  editExpense: mockAction('expenses', 'edit'),
  archiveExpense: mockAction('expenses', 'archive'),
  unarchiveExpense: mockAction('expenses', 'unarchive'),
  trashExpense: mockAction('expenses', 'trash'),
  restoreExpense: mockAction('expenses', 'restore'),
}));
jest.mock('./incomes', () => ({
  setIncomeReceived: mockAction('incomes', 'paid'),
  setIncomeSkipped: mockAction('incomes', 'skipped'),
  settleIncome: mockAction('incomes', 'settle'),
  editIncome: mockAction('incomes', 'edit'),
  archiveIncome: mockAction('incomes', 'archive'),
  unarchiveIncome: mockAction('incomes', 'unarchive'),
  trashIncome: mockAction('incomes', 'trash'),
  restoreIncome: mockAction('incomes', 'restore'),
}));

import type { RowEdit } from '@/lib/panel-edit';
import type { Settlement } from '@/lib/payment-confirmation';
import {
  archiveRow,
  saveRowEdit,
  restoreRow,
  setRowPaid,
  setRowSkipped,
  settleRow,
  trashRow,
  unarchiveRow,
} from './payment-row-actions';
/* eslint-enable import/first */

const settlement = { amount: 10 } as unknown as Settlement;
const edit = { name: 'x' } as unknown as RowEdit;

const actions: [
  string,
  (row: { id: string; direction: 'expense' | 'income' }) => unknown,
  unknown[],
][] = [
  ['paid', (row) => setRowPaid(row, true), [true]],
  ['skipped', (row) => setRowSkipped(row, false), [false]],
  ['settle', (row) => settleRow(row, settlement), [settlement]],
  ['edit', (row) => saveRowEdit(row, edit), [edit]],
  ['archive', archiveRow, []],
  ['unarchive', unarchiveRow, []],
  ['trash', trashRow, []],
  ['restore', restoreRow, []],
];

beforeEach(() => {
  mockCalls.length = 0;
});

describe.each(actions)('%s', (name, run, extraArgs) => {
  it('goes to the expenses store for an expense row', () => {
    run({ id: 'e1', direction: 'expense' });
    expect(mockCalls).toEqual([{ store: 'expenses', action: name, args: ['e1', ...extraArgs] }]);
  });

  it('goes to the incomes store for an income row', () => {
    run({ id: 'i1', direction: 'income' });
    expect(mockCalls).toEqual([{ store: 'incomes', action: name, args: ['i1', ...extraArgs] }]);
  });
});
