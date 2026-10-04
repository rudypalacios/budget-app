import { monthlyGroupTotals } from './statement-recommendation';

const NOW = new Date(2026, 9, 15); // October 2026

function payment(year: number, month: number, amount: number) {
  return { paidDate: new Date(year, month, 10), amountInDefaultCurrency: amount };
}

describe('monthlyGroupTotals', () => {
  it('sums each closed month, newest first', () => {
    const totals = monthlyGroupTotals(
      [payment(2026, 8, 200), payment(2026, 8, 6800), payment(2026, 7, 7100)],
      NOW,
      'GTQ',
    );
    expect(totals).toEqual([7000, 7100]);
  });

  it('leaves out the current month and later ones', () => {
    const totals = monthlyGroupTotals(
      [payment(2026, 9, 3000), payment(2026, 10, 100), payment(2026, 8, 7000)],
      NOW,
      'GTQ',
    );
    expect(totals).toEqual([7000]);
  });

  it('skips months with no payment instead of counting them as zero', () => {
    const totals = monthlyGroupTotals([payment(2026, 8, 7000), payment(2026, 5, 6500)], NOW, 'GTQ');
    expect(totals).toEqual([7000, 6500]);
  });

  it('keeps only the last six closed months', () => {
    const payments = Array.from({ length: 9 }, (_, index) =>
      payment(2026, 8 - index, 1000 + index),
    );
    const totals = monthlyGroupTotals(payments, NOW, 'GTQ');
    expect(totals).toHaveLength(6);
    expect(totals[0]).toBe(1000);
    expect(totals[5]).toBe(1005);
  });

  it('crosses a year boundary', () => {
    const totals = monthlyGroupTotals(
      [payment(2025, 11, 5000), payment(2026, 0, 5200)],
      new Date(2026, 1, 5),
      'GTQ',
    );
    expect(totals).toEqual([5200, 5000]);
  });

  it('rounds each total to the default currency', () => {
    const totals = monthlyGroupTotals([payment(2026, 8, 0.1), payment(2026, 8, 0.2)], NOW, 'GTQ');
    expect(totals).toEqual([0.3]);
  });

  it('is empty without payments', () => {
    expect(monthlyGroupTotals([], NOW, 'GTQ')).toEqual([]);
  });
});
