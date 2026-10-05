import type { PaymentRow } from './payments-dashboard';

// History is a settled ledger: paid rows (real money moved) plus skipped
// rows (a recurring instance the user explicitly chose not to pay this
// period, per data-model.md §12) — both are "done" for the period, unlike
// the still-open overdue/upcoming rows the Dashboard shows.
export function buildHistoryRows(rows: PaymentRow[]): PaymentRow[] {
  return rows.filter((row) => row.paid || row.skipped);
}

// The date a settled row belongs to (Historial redesign, §4.1/historial-v2):
// when the money actually moved (paidDate) — the same convention the
// Budget tab and the Dashboard's "completed" group use — so a bill due in
// August but paid on September 2nd sits under September. A skipped row
// moved no money, so it stays under the month it was due. `date` is the
// fallback for a paid row missing paidDate (never written that way today,
// but paidDate is nullable in the schema).
export function historyDate(row: PaymentRow): Date {
  if (row.skipped) return row.date;
  return row.paidDate ?? row.date;
}

export type HistoryMonthTotals = {
  received: number;
  paid: number;
  net: number;
};

export type HistoryMonth = HistoryMonthTotals & {
  // First instant of the month (local time) — the group's identity and the
  // input for its "septiembre de 2026" label.
  monthStart: Date;
  rows: PaymentRow[];
};

// In the default currency. Skipped rows count toward the month's movement
// count but not its money: skipping moves no money.
export function computeMonthTotals(rows: PaymentRow[]): HistoryMonthTotals {
  let received = 0;
  let paid = 0;
  for (const row of rows) {
    if (row.skipped) continue;
    if (row.direction === 'income') {
      received += row.amountInDefaultCurrency;
    } else {
      paid += row.amountInDefaultCurrency;
    }
  }
  return { received, paid, net: received - paid };
}

// Newest month first, newest row first within each month. Only months that
// actually have rows appear — so after filtering, a month left empty drops
// out on its own (§5).
export function groupHistoryByMonth(rows: PaymentRow[]): HistoryMonth[] {
  const byMonth = new Map<number, PaymentRow[]>();
  for (const row of rows) {
    const date = historyDate(row);
    const monthStart = new Date(date.getFullYear(), date.getMonth(), 1).getTime();
    const existing = byMonth.get(monthStart);
    if (existing) {
      existing.push(row);
    } else {
      byMonth.set(monthStart, [row]);
    }
  }

  return Array.from(byMonth.entries())
    .sort(([a], [b]) => b - a)
    .map(([monthStart, monthRows]) => {
      const sortedRows = [...monthRows].sort(
        (a, b) => historyDate(b).getTime() - historyDate(a).getTime(),
      );
      return {
        monthStart: new Date(monthStart),
        rows: sortedRows,
        ...computeMonthTotals(sortedRows),
      };
    });
}
