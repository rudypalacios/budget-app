import type { PaymentRow } from './payments-dashboard';

// Shared by the history-*.test.ts files: a settled expense row with every
// field filled, so each test only states what it's about.
export function historyRow(overrides: Partial<PaymentRow> = {}): PaymentRow {
  return {
    id: 'row-1',
    direction: 'expense',
    kind: 'recurringInstance',
    name: 'Internet',
    categoryId: 'cat-services',
    date: new Date(2026, 8, 22),
    amount: 250,
    currency: 'GTQ',
    amountInDefaultCurrency: 250,
    paid: true,
    paidDate: new Date(2026, 8, 22),
    skipped: false,
    skippedAt: null,
    recurringGroupId: null,
    definitionId: null,
    ...overrides,
  };
}
