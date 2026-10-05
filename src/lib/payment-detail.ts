import { formatDueDate } from '@/lib/format-date';
import { dueStatus, type DueStatus } from '@/lib/payment-summary';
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
  // How late or soon it is, whatever its state (the sheet only shows it for a
  // pending row).
  due: DueStatus;
  isRecurring: boolean;
  // Recurring expenses are monthly; a recurring income's schedule isn't on the
  // row, so it names none.
  frequency: 'monthly' | null;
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

  const due = dueStatus(row.date, context.now);
  const state: PaymentDetailState = isPaid ? 'paid' : isSkipped ? 'skipped' : due.kind;

  return {
    state,
    dateKind: isPaid ? 'paid' : 'due',
    date: isPaid ? row.paidDate : row.date,
    due,
    isRecurring: row.kind === 'recurringInstance',
    frequency: row.kind === 'recurringInstance' && row.direction === 'expense' ? 'monthly' : null,
    isEstimate: context.isEstimate,
    categoryName: context.categoryName,
    groupName: context.groupName,
    convertedAmount: row.currency === context.defaultCurrency ? null : row.amountInDefaultCurrency,
  };
}

// "Venció hace 4 días" / "Vence hoy" / "Vence: 01-ene-26" — the wording the
// row and the detail sheet share. An upcoming row shows its date, not a
// countdown, so it can be weighed against payday.
export function dueStatusText(
  status: DueStatus,
  t: (key: string, options?: Record<string, unknown>) => string,
  dueDate: Date,
  language: string,
): string {
  if (status.kind === 'overdue') return t('payments.due.overdue', { count: status.days });
  if (status.kind === 'today') return t('payments.due.today');
  return t('payments.due.upcoming', { date: formatDueDate(dueDate, language) });
}
