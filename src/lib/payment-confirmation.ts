import { roundMoney } from '@/lib/money';
import type { PaymentRow } from '@/lib/payments-dashboard';

// Panel redesign (fase 3a, RN-PAN-B1-B13, panel-v4 prototype §10) — the
// arithmetic and rules behind confirming a payment, kept pure so they can be
// unit tested; the sheet only parses what the user typed and shows the result.

// RN-PAN-B7: a derived rate this far from the configured one is probably a
// typo (a missing digit, the wrong amount in the wrong field).
export const FX_DEVIATION_LIMIT = 0.15;

// RN-PAN-B9: payments in a row confirmed at exactly the budgeted amount
// before the app offers to treat the recurring as fixed.
export const FIXED_STREAK_LENGTH = 3;

// What the Panel needs to know about a row's recurring definition.
export type PaymentDefinitionInfo = {
  fixedAmount?: boolean;
  isStatementRemainder?: boolean;
};

function isRecurringInstance(row: PaymentRow): boolean {
  return row.kind === 'recurringInstance';
}

function isFixed(definition: PaymentDefinitionInfo | undefined): boolean {
  return definition?.fixedAmount === true;
}

function isRemainder(definition: PaymentDefinitionInfo | undefined): boolean {
  return definition?.isStatementRemainder === true;
}

// RN-PAN-B1: marking a row paid asks for confirmation when its amount isn't
// settled — a foreign currency (the real rate is only known when it is
// charged), a recurring that isn't fixed, or a statement remainder. `force`
// is "Pagar otro monto…". A recurring whose definition can't be found counts
// as not fixed: asking is the safe side.
export function needsConfirmation(
  row: PaymentRow,
  definition: PaymentDefinitionInfo | undefined,
  defaultCurrency: string,
  force = false,
): boolean {
  if (force) return true;
  if (row.currency !== defaultCurrency) return true;
  if (isRemainder(definition)) return true;
  return isRecurringInstance(row) && !isFixed(definition);
}

// RN-PAN-F2: "≈" on the amount while it is still only an estimate.
export function isEstimatedAmount(
  row: PaymentRow,
  definition: PaymentDefinitionInfo | undefined,
): boolean {
  if (row.paid || row.skipped) return false;
  return isRemainder(definition) || (isRecurringInstance(row) && !isFixed(definition));
}

// Whether the native amount can be edited in the sheet (RN-PAN-B3): always
// for a foreign currency, and for a recurring that is not fixed or when the
// user asked to pay another amount. Never for the remainder — it is derived.
export function isAmountEditable(
  row: PaymentRow,
  definition: PaymentDefinitionInfo | undefined,
  defaultCurrency: string,
  force: boolean,
): boolean {
  if (isRemainder(definition)) return false;
  if (row.currency !== defaultCurrency) return true;
  return isRecurringInstance(row) && (!isFixed(definition) || force);
}

// RN-PAN-B4: the rate of this payment is whatever it really cost.
export function deriveRate(nativeAmount: number, chargedAmount: number): number | null {
  if (!(nativeAmount > 0) || !(chargedAmount > 0)) return null;
  return chargedAmount / nativeAmount;
}

// RN-PAN-B6: typing the native amount fills in the charged one from the
// estimated rate (until the user types the charged amount themselves).
export function estimateCharged(
  nativeAmount: number,
  estimatedRate: number,
  defaultCurrency: string,
): number {
  return roundMoney(nativeAmount * estimatedRate, defaultCurrency);
}

// RN-PAN-B7: how far (as a fraction) the derived rate is from the estimated
// one; null when either can't be worked out.
export function fxDeviation(derivedRate: number | null, estimatedRate: number): number | null {
  if (derivedRate === null || !(estimatedRate > 0)) return null;
  return Math.abs(derivedRate - estimatedRate) / estimatedRate;
}

// RN-PAN-B12: what the statement remainder is — the typed total minus every
// other member being paid. Valid only when something is left.
export function residualAmount(
  statementTotal: number,
  othersChargedTotal: number,
  defaultCurrency: string,
): { amount: number; isValid: boolean } | null {
  if (!Number.isFinite(statementTotal)) return null;
  const amount = roundMoney(statementTotal - othersChargedTotal, defaultCurrency);
  return { amount, isValid: amount > 0 };
}

// RN-PAN-B9: a recurring variable that has been confirmed at exactly the
// budgeted amount N times in a row can be marked fixed. `history` is the
// definition's paid instances, newest first.
export function consecutiveAtBudget(
  history: readonly { amount: number | null; expectedAmount: number | null }[],
): number {
  let streak = 0;
  for (const payment of history) {
    if (payment.amount === null || payment.amount !== payment.expectedAmount) break;
    streak += 1;
  }
  return streak;
}

export function canOfferFixed(streak: number): boolean {
  return streak >= FIXED_STREAK_LENGTH;
}

// What gets stored on a settled record. `exchangeRateToDefault` is derived
// from the amounts and kept with every decimal (src/lib/money.ts).
export type Settlement = {
  amount: number;
  currency: string;
  exchangeRateToDefault: number;
  amountInDefaultCurrency: number;
};

export type SettlementInput = {
  nativeAmount: number;
  chargedAmount: number;
  currency: string;
  defaultCurrency: string;
};

export function buildSettlement({
  nativeAmount,
  chargedAmount,
  currency,
  defaultCurrency,
}: SettlementInput): Settlement | null {
  if (!(nativeAmount > 0) || !(chargedAmount > 0)) return null;
  if (currency === defaultCurrency) {
    const amount = roundMoney(nativeAmount, currency);
    return { amount, currency, exchangeRateToDefault: 1, amountInDefaultCurrency: amount };
  }
  const amount = roundMoney(nativeAmount, currency);
  const charged = roundMoney(chargedAmount, defaultCurrency);
  return {
    amount,
    currency,
    exchangeRateToDefault: charged / amount,
    amountInDefaultCurrency: charged,
  };
}

// The remainder is stored in the default currency, where the group's members
// add up (RN-PAN-B12).
export function buildRemainderSettlement(amount: number, defaultCurrency: string): Settlement {
  const rounded = roundMoney(amount, defaultCurrency);
  return {
    amount: rounded,
    currency: defaultCurrency,
    exchangeRateToDefault: 1,
    amountInDefaultCurrency: rounded,
  };
}

// The primary button's live label (RN-PAN-B7, §10): the amounts when one row
// is being paid, a generic one when several are, and "save anyway" once the
// rate warning is up.
export type PaymentButton =
  | { kind: 'invalid' }
  | { kind: 'group' }
  | { kind: 'saveAnyway' }
  | { kind: 'pay'; charged: number }
  | { kind: 'payForeign'; native: number; currency: string; charged: number };

export function paymentButton(input: {
  isGroup: boolean;
  isValid: boolean;
  isWarningShown: boolean;
  native: number;
  chargedAmount: number;
  currency: string;
  defaultCurrency: string;
}): PaymentButton {
  if (input.isGroup) return { kind: 'group' };
  if (!input.isValid) return { kind: 'invalid' };
  if (input.isWarningShown) return { kind: 'saveAnyway' };
  if (input.currency === input.defaultCurrency)
    return { kind: 'pay', charged: input.chargedAmount };
  return {
    kind: 'payForeign',
    native: input.native,
    currency: input.currency,
    charged: input.chargedAmount,
  };
}
