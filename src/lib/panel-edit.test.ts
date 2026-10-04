import { buildRowEdit, editableFields, type EditInput } from './panel-edit';
import type { PaymentRow } from './payments-dashboard';

function row(overrides: Partial<PaymentRow> = {}): PaymentRow {
  return {
    id: 'row',
    direction: 'expense',
    kind: 'oneTime',
    name: 'Internet',
    categoryId: 'cat',
    date: new Date(2026, 8, 25),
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

function input(overrides: Partial<EditInput> = {}): EditInput {
  return {
    name: 'Internet',
    categoryId: 'cat',
    native: 100,
    charged: 100,
    date: new Date(2026, 8, 25),
    ...overrides,
  };
}

describe('editableFields', () => {
  it('lets a one-time row change everything', () => {
    expect(editableFields(row(), 'GTQ')).toEqual({
      name: true,
      category: true,
      amount: true,
      charged: false,
      date: true,
    });
  });

  it('limits a recurring instance to amount and date', () => {
    const fields = editableFields(row({ kind: 'recurringInstance' }), 'GTQ');
    expect(fields).toMatchObject({ name: false, category: false, amount: true, date: true });
  });

  it('asks for the charged amount only on a foreign row', () => {
    expect(editableFields(row({ currency: 'USD' }), 'GTQ').charged).toBe(true);
  });

  it('lets a paid row change only its date (decision #2)', () => {
    expect(editableFields(row({ paid: true }), 'GTQ')).toEqual({
      name: false,
      category: false,
      amount: false,
      charged: false,
      date: true,
    });
  });
});

describe('buildRowEdit', () => {
  it('returns the changed fields of a one-time row, name trimmed', () => {
    const edit = buildRowEdit(
      row(),
      input({ name: '  Fibra  ', native: 120, charged: 120 }),
      'GTQ',
    );
    expect(edit).toMatchObject({ name: 'Fibra', categoryId: 'cat' });
    expect(edit?.settlement).toMatchObject({ amount: 120, amountInDefaultCurrency: 120 });
  });

  it('leaves the settlement out when the amount did not change', () => {
    const edit = buildRowEdit(row(), input({ date: new Date(2026, 8, 30) }), 'GTQ');
    expect(edit?.settlement).toBeUndefined();
    expect(edit?.date).toEqual(new Date(2026, 8, 30));
  });

  it('derives the rate of a foreign row from what was charged', () => {
    const foreign = row({ currency: 'USD', amount: 10, amountInDefaultCurrency: 78 });
    const edit = buildRowEdit(foreign, input({ native: 12, charged: 96 }), 'GTQ');
    expect(edit?.settlement).toMatchObject({
      amount: 12,
      amountInDefaultCurrency: 96,
      exchangeRateToDefault: 8,
    });
  });

  it('keeps the stored rate of an untouched foreign row', () => {
    const foreign = row({ currency: 'USD', amount: 10, amountInDefaultCurrency: 78 });
    const edit = buildRowEdit(foreign, input({ native: 10, charged: 78 }), 'GTQ');
    expect(edit?.settlement).toBeUndefined();
  });

  it('on a paid row ignores everything but the date', () => {
    const edit = buildRowEdit(
      row({ paid: true }),
      input({ name: '', native: 0, date: new Date(2026, 9, 1) }),
      'GTQ',
    );
    expect(edit).toEqual({ date: new Date(2026, 9, 1) });
  });

  it.each([
    ['an empty name', { name: '  ' }],
    ['no category', { categoryId: '' }],
    ['a zero amount', { native: 0 }],
    ['no date', { date: null }],
    ['an invalid date', { date: new Date('nope') }],
  ])('is not valid with %s', (_label, patch) => {
    expect(buildRowEdit(row(), input(patch), 'GTQ')).toBeNull();
  });

  it('is not valid when a foreign row has no charged amount', () => {
    const foreign = row({ currency: 'USD', amount: 10, amountInDefaultCurrency: 78 });
    expect(buildRowEdit(foreign, input({ native: 10, charged: 0 }), 'GTQ')).toBeNull();
  });

  it('does not require a name or category on a recurring instance', () => {
    const instance = row({ kind: 'recurringInstance' });
    expect(buildRowEdit(instance, input({ name: '', categoryId: '' }), 'GTQ')).not.toBeNull();
  });
});
