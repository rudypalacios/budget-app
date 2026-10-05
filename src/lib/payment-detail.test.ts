import { buildPaymentDetail, type PaymentDetailContext } from './payment-detail';
import type { PaymentRow } from './payments-dashboard';

const NOW = new Date(2026, 9, 5, 12);

const context: PaymentDetailContext = {
  categoryName: 'Servicios',
  groupName: null,
  isEstimate: false,
  defaultCurrency: 'GTQ',
  now: NOW,
};

function row(overrides: Partial<PaymentRow> = {}): PaymentRow {
  return {
    id: 'r1',
    direction: 'expense',
    kind: 'oneTime',
    name: 'Luz',
    categoryId: 'c1',
    date: new Date(2026, 9, 1),
    amount: 300,
    currency: 'GTQ',
    amountInDefaultCurrency: 300,
    paid: false,
    paidDate: null,
    skipped: false,
    skippedAt: null,
    recurringGroupId: null,
    definitionId: null,
    ...overrides,
  };
}

describe('buildPaymentDetail', () => {
  it('a pending row shows its due date and how late or soon it is', () => {
    const overdue = buildPaymentDetail(row(), context);
    expect(overdue).toMatchObject({
      state: 'overdue',
      dateKind: 'due',
      date: new Date(2026, 9, 1),
    });

    expect(buildPaymentDetail(row({ date: new Date(2026, 9, 5) }), context).state).toBe('today');
    expect(buildPaymentDetail(row({ date: new Date(2026, 9, 10) }), context).state).toBe(
      'upcoming',
    );
  });

  it('a paid row shows when it was paid, not its due date', () => {
    const paidDate = new Date(2026, 9, 4);
    const detail = buildPaymentDetail(row({ paid: true, paidDate }), context);
    expect(detail).toMatchObject({ state: 'paid', dateKind: 'paid', date: paidDate });
  });

  it('keeps a paid row without a paidDate (old record) instead of faking a date', () => {
    const detail = buildPaymentDetail(row({ paid: true, paidDate: null }), context);
    expect(detail).toMatchObject({ state: 'paid', dateKind: 'paid', date: null });
  });

  it('a skipped row keeps its due date and is not "overdue"', () => {
    const detail = buildPaymentDetail(row({ kind: 'recurringInstance', skipped: true }), context);
    expect(detail).toMatchObject({ state: 'skipped', dateKind: 'due', date: new Date(2026, 9, 1) });
  });

  it('a paid row that was also skipped counts as paid', () => {
    expect(buildPaymentDetail(row({ paid: true, skipped: true }), context).state).toBe('paid');
  });

  it('tells a recurring instance from a one-time record', () => {
    expect(buildPaymentDetail(row({ kind: 'recurringInstance' }), context).isRecurring).toBe(true);
    expect(buildPaymentDetail(row(), context).isRecurring).toBe(false);
  });

  it('gives the default-currency equivalent only for another currency', () => {
    expect(buildPaymentDetail(row(), context).convertedAmount).toBeNull();
    const foreign = row({ currency: 'EUR', amount: 25, amountInDefaultCurrency: 220 });
    expect(buildPaymentDetail(foreign, context).convertedAmount).toBe(220);
  });

  it('passes the category, group and estimate flag through', () => {
    const detail = buildPaymentDetail(row(), {
      ...context,
      groupName: 'Gastos de casa',
      isEstimate: true,
    });
    expect(detail).toMatchObject({
      categoryName: 'Servicios',
      groupName: 'Gastos de casa',
      isEstimate: true,
    });
  });

  it('names the frequency only for a recurring expense', () => {
    expect(buildPaymentDetail(row({ kind: 'recurringInstance' }), context).frequency).toBe(
      'monthly',
    );
    expect(buildPaymentDetail(row(), context).frequency).toBeNull();
    const income = row({ kind: 'recurringInstance', direction: 'income' });
    expect(buildPaymentDetail(income, context).frequency).toBeNull();
  });

  it('keeps how late or soon a row is', () => {
    expect(buildPaymentDetail(row(), context).due).toEqual({ kind: 'overdue', days: 4 });
  });
});
