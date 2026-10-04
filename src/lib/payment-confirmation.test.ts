import {
  buildRemainderSettlement,
  buildSettlement,
  canOfferFixed,
  consecutiveAtBudget,
  deriveRate,
  estimateCharged,
  fxDeviation,
  isAmountEditable,
  isEstimatedAmount,
  needsConfirmation,
  paymentButton,
  residualAmount,
} from './payment-confirmation';
import type { PaymentRow } from './payments-dashboard';

function row(overrides: Partial<PaymentRow> = {}): PaymentRow {
  return {
    id: 'r',
    direction: 'expense',
    kind: 'recurringInstance',
    name: 'Internet',
    categoryId: 'c',
    date: new Date(2026, 8, 22),
    amount: 250,
    currency: 'GTQ',
    amountInDefaultCurrency: 250,
    paid: false,
    paidDate: null,
    skipped: false,
    skippedAt: null,
    recurringGroupId: null,
    definitionId: 'd',
    ...overrides,
  };
}

describe('needsConfirmation', () => {
  it('pays a fixed recurring in the default currency straight away', () => {
    expect(needsConfirmation(row(), { fixedAmount: true }, 'GTQ')).toBe(false);
  });

  it('asks for a recurring that is not fixed', () => {
    expect(needsConfirmation(row(), {}, 'GTQ')).toBe(true);
    expect(needsConfirmation(row(), undefined, 'GTQ')).toBe(true);
  });

  it('asks for any foreign-currency row, even a one-time one', () => {
    const foreign = row({ kind: 'oneTime', currency: 'USD', definitionId: null });
    expect(needsConfirmation(foreign, undefined, 'GTQ')).toBe(true);
  });

  it('asks for the statement remainder even when fixed', () => {
    expect(needsConfirmation(row(), { fixedAmount: true, isStatementRemainder: true }, 'GTQ')).toBe(
      true,
    );
  });

  it('pays a one-time row in the default currency straight away', () => {
    expect(needsConfirmation(row({ kind: 'oneTime', definitionId: null }), undefined, 'GTQ')).toBe(
      false,
    );
  });

  it('asks when the user chose to pay another amount', () => {
    expect(needsConfirmation(row(), { fixedAmount: true }, 'GTQ', true)).toBe(true);
  });
});

describe('isEstimatedAmount', () => {
  it('flags a pending variable recurring and the remainder', () => {
    expect(isEstimatedAmount(row(), {})).toBe(true);
    expect(isEstimatedAmount(row(), { fixedAmount: true, isStatementRemainder: true })).toBe(true);
  });

  it('does not flag a fixed recurring, a one-time row or a settled row', () => {
    expect(isEstimatedAmount(row(), { fixedAmount: true })).toBe(false);
    expect(isEstimatedAmount(row({ kind: 'oneTime' }), undefined)).toBe(false);
    expect(isEstimatedAmount(row({ paid: true }), {})).toBe(false);
    expect(isEstimatedAmount(row({ skipped: true }), {})).toBe(false);
  });
});

describe('isAmountEditable', () => {
  it('is editable for a foreign currency and for a variable recurring', () => {
    expect(isAmountEditable(row({ currency: 'USD' }), { fixedAmount: true }, 'GTQ', false)).toBe(
      true,
    );
    expect(isAmountEditable(row(), {}, 'GTQ', false)).toBe(true);
  });

  it('is not editable for a fixed recurring unless another amount was asked for', () => {
    expect(isAmountEditable(row(), { fixedAmount: true }, 'GTQ', false)).toBe(false);
    expect(isAmountEditable(row(), { fixedAmount: true }, 'GTQ', true)).toBe(true);
  });

  it('is never editable for the remainder', () => {
    expect(isAmountEditable(row(), { isStatementRemainder: true }, 'GTQ', true)).toBe(false);
  });
});

describe('rates', () => {
  it('derives the rate from what was charged', () => {
    expect(deriveRate(13.88, 108.5)).toBeCloseTo(7.817, 3);
  });

  it('has no rate for an empty or non-positive amount', () => {
    expect(deriveRate(0, 100)).toBeNull();
    expect(deriveRate(10, 0)).toBeNull();
    expect(deriveRate(NaN, 10)).toBeNull();
  });

  it('estimates the charged amount from the configured rate, rounded once', () => {
    expect(estimateCharged(13.88, 7.77, 'GTQ')).toBe(107.85);
  });

  it('measures the deviation from the estimated rate', () => {
    expect(fxDeviation(7.817, 7.77)).toBeCloseTo(0.006, 3);
    expect(fxDeviation(14.41, 7.77)).toBeGreaterThan(0.15);
    expect(fxDeviation(null, 7.77)).toBeNull();
  });
});

describe('residualAmount', () => {
  it('is the total minus the others', () => {
    expect(residualAmount(300, 199.99, 'GTQ')).toEqual({ amount: 100.01, isValid: true });
  });

  it('is invalid when nothing is left or the total is smaller', () => {
    expect(residualAmount(200, 200, 'GTQ')?.isValid).toBe(false);
    expect(residualAmount(100, 150, 'GTQ')).toEqual({ amount: -50, isValid: false });
  });

  it('is null when the total is not a number', () => {
    expect(residualAmount(NaN, 10, 'GTQ')).toBeNull();
  });
});

describe('consecutiveAtBudget / canOfferFixed', () => {
  const at = (amount: number | null, expectedAmount: number | null) => ({ amount, expectedAmount });

  it('counts the newest payments confirmed exactly at the budget', () => {
    expect(consecutiveAtBudget([at(100, 100), at(100, 100), at(120, 100), at(100, 100)])).toBe(2);
  });

  it('stops at the first one that differs or has no amount', () => {
    expect(consecutiveAtBudget([at(90, 100), at(100, 100)])).toBe(0);
    expect(consecutiveAtBudget([at(null, 100)])).toBe(0);
    expect(consecutiveAtBudget([])).toBe(0);
  });

  it('offers "fixed" from three in a row', () => {
    expect(canOfferFixed(2)).toBe(false);
    expect(canOfferFixed(3)).toBe(true);
  });
});

describe('buildSettlement', () => {
  it('stores a default-currency payment at rate 1', () => {
    expect(
      buildSettlement({
        nativeAmount: 312.5,
        chargedAmount: 312.5,
        currency: 'GTQ',
        defaultCurrency: 'GTQ',
      }),
    ).toEqual({
      amount: 312.5,
      currency: 'GTQ',
      exchangeRateToDefault: 1,
      amountInDefaultCurrency: 312.5,
    });
  });

  it('derives the rate of a foreign payment from what was charged, unrounded', () => {
    const settlement = buildSettlement({
      nativeAmount: 13.88,
      chargedAmount: 108.5,
      currency: 'USD',
      defaultCurrency: 'GTQ',
    });

    expect(settlement?.amount).toBe(13.88);
    expect(settlement?.amountInDefaultCurrency).toBe(108.5);
    expect(settlement?.exchangeRateToDefault).toBeCloseTo(108.5 / 13.88, 10);
  });

  it('refuses an empty amount', () => {
    expect(
      buildSettlement({
        nativeAmount: 0,
        chargedAmount: 10,
        currency: 'USD',
        defaultCurrency: 'GTQ',
      }),
    ).toBeNull();
  });

  it('stores the remainder in the default currency', () => {
    expect(buildRemainderSettlement(100.014, 'GTQ')).toEqual({
      amount: 100.01,
      currency: 'GTQ',
      exchangeRateToDefault: 1,
      amountInDefaultCurrency: 100.01,
    });
  });
});

describe('paymentButton', () => {
  const base = {
    isGroup: false,
    isValid: true,
    isWarningShown: false,
    native: 13.88,
    chargedAmount: 108.5,
    currency: 'USD',
    defaultCurrency: 'GTQ',
  };

  it('shows both amounts for a foreign payment and one for the default currency', () => {
    expect(paymentButton(base)).toEqual({
      kind: 'payForeign',
      native: 13.88,
      currency: 'USD',
      charged: 108.5,
    });
    expect(paymentButton({ ...base, currency: 'GTQ', chargedAmount: 312.5 })).toEqual({
      kind: 'pay',
      charged: 312.5,
    });
  });

  it('is generic for a group, plain when invalid, and "save anyway" under a warning', () => {
    expect(paymentButton({ ...base, isGroup: true })).toEqual({ kind: 'group' });
    expect(paymentButton({ ...base, isValid: false })).toEqual({ kind: 'invalid' });
    expect(paymentButton({ ...base, isWarningShown: true })).toEqual({ kind: 'saveAnyway' });
  });
});
