import { dueStatus } from '@/lib/payment-summary';
import type { PaymentRow } from '@/lib/payments-dashboard';

// What a row's detail sheet shows beyond the row itself (Panel redesign, v6
// mockup): the data the list no longer carries — the date, the category, what
// kind of record it is and its group. Worked out here, not in the component,
// so which facts apply to which row can be tested.
export type PaymentDetailState = 'paid' | 'skipped' | 'overdue' | 'today' | 'upcoming';

export type PaymentDetail = {
  state: PaymentDetailState;
  // A settled row shows when it was paid/received; a pending one, its due
  // date. paidDate can be missing on an old settled record.
  dateKind: 'paid' | 'due';
  date: Date | null;
  isRecurring: boolean;
  isEstimate: boolean;
  categoryName: string;
  groupName: string | null;
  // The default-currency equivalent, only for a row in another currency.
  convertedAmount: number | null;
};

export type PaymentDetailContext = {
  categoryName: string;
  groupName: string | null;
  isEstimate: boolean;
  defaultCurrency: string;
  now: Date;
};

export function buildPaymentDetail(row: PaymentRow, context: PaymentDetailContext): PaymentDetail {
  const isPaid = row.paid;
  const isSkipped = row.skipped && !row.paid;

  const state: PaymentDetailState = isPaid
    ? 'paid'
    : isSkipped
      ? 'skipped'
      : dueStatus(row.date, context.now).kind;

  return {
    state,
    dateKind: isPaid ? 'paid' : 'due',
    date: isPaid ? row.paidDate : row.date,
    isRecurring: row.kind === 'recurringInstance',
    isEstimate: context.isEstimate,
    categoryName: context.categoryName,
    groupName: context.groupName,
    convertedAmount: row.currency === context.defaultCurrency ? null : row.amountInDefaultCurrency,
  };
}
