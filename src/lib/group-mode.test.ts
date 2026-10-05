import { isSelectableForGrouping, validateGroupCreation } from './group-mode';
import type { PaymentRow } from './payments-dashboard';

function row(overrides: Partial<PaymentRow> = {}): PaymentRow {
  return {
    id: 'row',
    direction: 'expense',
    kind: 'oneTime',
    name: 'Row',
    categoryId: 'cat',
    date: new Date(2026, 9, 12),
    amount: 100,
    currency: 'GTQ',
    amountInDefaultCurrency: 100,
    paid: false,
    paidDate: null,
    skipped: false,
    skippedAt: null,
    recurringGroupId: null,
    definitionId: null,
    ...overrides,
  };
}

describe('isSelectableForGrouping', () => {
  it('accepts a pending, loose expense', () => {
    expect(isSelectableForGrouping(row(), false)).toBe(true);
    expect(isSelectableForGrouping(row({ kind: 'recurringInstance' }), false)).toBe(true);
  });

  it.each([
    ['an income', { direction: 'income' as const }],
    ['a paid row', { paid: true }],
    ['a skipped row', { skipped: true }],
    ['a row already in a group', { recurringGroupId: 'g1' }],
  ])('rejects %s', (_label, patch) => {
    expect(isSelectableForGrouping(row(patch), false)).toBe(false);
  });

  it('rejects the statement remainder', () => {
    expect(isSelectableForGrouping(row(), true)).toBe(false);
  });
});

describe('validateGroupCreation', () => {
  it('needs at least two rows, reported before the name', () => {
    expect(validateGroupCreation(0, '')).toBe('tooFew');
    expect(validateGroupCreation(1, 'Tarjeta')).toBe('tooFew');
  });

  it('needs a name that is not just spaces', () => {
    expect(validateGroupCreation(2, '')).toBe('noName');
    expect(validateGroupCreation(3, '   ')).toBe('noName');
  });

  it('is fine with two rows and a name', () => {
    expect(validateGroupCreation(2, 'Tarjeta')).toBeNull();
  });
});
