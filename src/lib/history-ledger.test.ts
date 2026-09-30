import {
  buildHistoryRows,
  computeMonthTotals,
  groupHistoryByMonth,
  historyDate,
} from './history-ledger';
import { historyRow } from './history-test-fixtures';

describe('buildHistoryRows', () => {
  it('keeps paid and skipped rows and drops still-open ones', () => {
    const paid = historyRow({ id: 'paid' });
    const skipped = historyRow({ id: 'skipped', paid: false, paidDate: null, skipped: true });
    const open = historyRow({ id: 'open', paid: false, paidDate: null });

    expect(buildHistoryRows([paid, skipped, open]).map((row) => row.id)).toEqual([
      'paid',
      'skipped',
    ]);
  });
});

describe('historyDate', () => {
  it('uses paidDate for a paid row, not the due date', () => {
    const row = historyRow({ date: new Date(2026, 7, 22), paidDate: new Date(2026, 8, 2) });
    expect(historyDate(row)).toEqual(new Date(2026, 8, 2));
  });

  it('uses the due date for a skipped row', () => {
    const row = historyRow({
      date: new Date(2026, 4, 24),
      paid: false,
      paidDate: null,
      skipped: true,
    });
    expect(historyDate(row)).toEqual(new Date(2026, 4, 24));
  });

  it('falls back to the due date for a paid row without paidDate', () => {
    const row = historyRow({ date: new Date(2026, 6, 1), paidDate: null });
    expect(historyDate(row)).toEqual(new Date(2026, 6, 1));
  });
});

describe('computeMonthTotals', () => {
  it('sums received and paid in the default currency and ignores skipped rows', () => {
    const totals = computeMonthTotals([
      historyRow({
        direction: 'income',
        amount: 300,
        currency: 'USD',
        amountInDefaultCurrency: 2328,
      }),
      historyRow({ amountInDefaultCurrency: 250 }),
      historyRow({ amountInDefaultCurrency: 150, paid: false, paidDate: null, skipped: true }),
    ]);
    expect(totals).toEqual({ received: 2328, paid: 250, net: 2078 });
  });

  it('gives a negative net when more was paid than received', () => {
    expect(computeMonthTotals([historyRow({ amountInDefaultCurrency: 80 })]).net).toBe(-80);
  });
});

describe('groupHistoryByMonth', () => {
  it('groups by the month of historyDate, newest month and newest row first', () => {
    const lateAugustBillPaidInSeptember = historyRow({
      id: 'late',
      date: new Date(2026, 7, 22),
      paidDate: new Date(2026, 8, 2),
    });
    const septemberBill = historyRow({ id: 'sep', paidDate: new Date(2026, 8, 19) });
    const augustBill = historyRow({ id: 'aug', paidDate: new Date(2026, 7, 10) });

    const months = groupHistoryByMonth([lateAugustBillPaidInSeptember, augustBill, septemberBill]);

    expect(months.map((month) => month.monthStart)).toEqual([
      new Date(2026, 8, 1),
      new Date(2026, 7, 1),
    ]);
    expect(months[0].rows.map((row) => row.id)).toEqual(['sep', 'late']);
    expect(months[1].rows.map((row) => row.id)).toEqual(['aug']);
  });

  it('attaches each month its own totals', () => {
    const months = groupHistoryByMonth([
      historyRow({ direction: 'income', amountInDefaultCurrency: 1000 }),
      historyRow({ amountInDefaultCurrency: 400 }),
    ]);
    expect(months[0]).toMatchObject({ received: 1000, paid: 400, net: 600 });
  });

  it('returns no months for no rows', () => {
    expect(groupHistoryByMonth([])).toEqual([]);
  });
});
