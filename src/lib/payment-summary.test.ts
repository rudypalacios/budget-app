import { dueStatus, entryTransition, summarizeDashboard } from './payment-summary';
import type { PaymentRow } from './payments-dashboard';
import type { DashboardBucket, DashboardSections, GroupSection } from './recurring-groups';

// Wednesday, mid-month, mid-day: the time of day must never matter.
const TODAY = new Date(2026, 8, 19, 15, 30);

function row(overrides: Partial<PaymentRow> = {}): PaymentRow {
  return {
    id: 'row',
    direction: 'expense',
    kind: 'oneTime',
    name: 'Row',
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
    ...overrides,
  };
}

function group(id: string, members: PaymentRow[]): GroupSection<PaymentRow> {
  return {
    groupId: id,
    name: id,
    subtotal: members.reduce((sum, member) => sum + member.amountInDefaultCurrency, 0),
    members,
  };
}

const empty: DashboardBucket = { rows: [], groups: [] };

function sections(partial: Partial<DashboardSections>): DashboardSections {
  return { overdue: empty, upcoming: empty, completed: empty, ...partial };
}

describe('dueStatus', () => {
  it('reports days overdue, as a positive number', () => {
    expect(dueStatus(new Date(2026, 8, 4), TODAY)).toEqual({ kind: 'overdue', days: 15 });
    expect(dueStatus(new Date(2026, 8, 18), TODAY)).toEqual({ kind: 'overdue', days: 1 });
  });

  it('treats the same calendar day as today, whatever the time', () => {
    expect(dueStatus(new Date(2026, 8, 19, 0, 0), TODAY)).toEqual({ kind: 'today', days: 0 });
    expect(dueStatus(new Date(2026, 8, 19, 23, 59), TODAY)).toEqual({ kind: 'today', days: 0 });
  });

  it('reports days until due', () => {
    expect(dueStatus(new Date(2026, 8, 20), TODAY)).toEqual({ kind: 'upcoming', days: 1 });
    expect(dueStatus(new Date(2026, 9, 3), TODAY)).toEqual({ kind: 'upcoming', days: 14 });
  });

  it('counts calendar days across a month boundary', () => {
    expect(dueStatus(new Date(2026, 9, 1), new Date(2026, 8, 30))).toEqual({
      kind: 'upcoming',
      days: 1,
    });
  });
});

describe('summarizeDashboard', () => {
  it('totals each section from its own expenses and counts entries, not members', () => {
    const overdueRow = row({
      id: 'o',
      date: new Date(2026, 8, 4),
      amountInDefaultCurrency: 107.85,
    });
    const upcomingRow = row({ id: 'u', amountInDefaultCurrency: 250 });
    const paidRow = row({ id: 'p', paid: true, amountInDefaultCurrency: 295 });
    const summary = summarizeDashboard(
      sections({
        overdue: { rows: [overdueRow], groups: [] },
        upcoming: {
          rows: [upcomingRow],
          groups: [
            group('g', [
              row({ id: 'g1', amountInDefaultCurrency: 150 }),
              row({ id: 'g2', amountInDefaultCurrency: 50 }),
            ]),
          ],
        },
        completed: { rows: [paidRow], groups: [] },
      }),
      TODAY,
    );

    expect(summary.overdue).toEqual({ count: 1, total: 107.85 });
    // One row plus one group = 2 entries; 250 + 150 + 50 to pay.
    expect(summary.upcoming).toEqual({ count: 2, total: 450 });
    expect(summary.completed).toEqual({ count: 1, total: 295 });
    expect(summary.toPay).toBeCloseTo(557.85);
  });

  it('under Overdue, a group only adds its members that are actually overdue', () => {
    const summary = summarizeDashboard(
      sections({
        overdue: {
          rows: [],
          groups: [
            group('g', [
              row({ id: 'late', date: new Date(2026, 8, 18), amountInDefaultCurrency: 50 }),
              row({ id: 'later', date: new Date(2026, 8, 30), amountInDefaultCurrency: 200 }),
            ]),
          ],
        },
      }),
      TODAY,
    );

    expect(summary.overdue).toEqual({ count: 1, total: 50 });
    // The strip still owes the not-yet-due member (RN-PAN-F7).
    expect(summary.toPay).toBe(250);
  });

  it('leaves skipped expenses out of every total (RN-PAN-C2)', () => {
    const summary = summarizeDashboard(
      sections({
        upcoming: {
          rows: [row({ id: 's', amountInDefaultCurrency: 999, skipped: true })],
          groups: [],
        },
        completed: {
          rows: [row({ id: 'sk', amountInDefaultCurrency: 777, skipped: true })],
          groups: [],
        },
      }),
      TODAY,
    );

    expect(summary.upcoming.total).toBe(0);
    expect(summary.completed.total).toBe(0);
    expect(summary.toPay).toBe(0);
  });

  it('does not count paid members of an open group as pending, nor as completed', () => {
    const summary = summarizeDashboard(
      sections({
        upcoming: {
          rows: [],
          groups: [
            group('g', [
              row({ id: 'paid', paid: true, amountInDefaultCurrency: 150 }),
              row({ id: 'open', amountInDefaultCurrency: 50 }),
            ]),
          ],
        },
      }),
      TODAY,
    );

    expect(summary.upcoming.total).toBe(50);
    expect(summary.completed.total).toBe(0);
  });

  it('keeps income out of the expense totals and reports the nearest pending one', () => {
    const summary = summarizeDashboard(
      sections({
        upcoming: {
          rows: [
            row({
              id: 'far',
              direction: 'income',
              date: new Date(2026, 9, 5),
              amountInDefaultCurrency: 100,
            }),
            row({
              id: 'near',
              direction: 'income',
              date: new Date(2026, 8, 30),
              amountInDefaultCurrency: 6755.48,
            }),
          ],
          groups: [],
        },
      }),
      TODAY,
    );

    expect(summary.upcoming.total).toBe(0);
    expect(summary.toPay).toBe(0);
    expect(summary.income.total).toBeCloseTo(6855.48);
    expect(summary.income.next).toEqual({ kind: 'upcoming', days: 11 });
  });

  it('reports an overdue income as overdue instead of a negative countdown', () => {
    const summary = summarizeDashboard(
      sections({
        overdue: {
          rows: [row({ id: 'inc', direction: 'income', date: new Date(2026, 8, 16) })],
          groups: [],
        },
      }),
      TODAY,
    );

    expect(summary.income.next).toEqual({ kind: 'overdue', days: 3 });
  });

  it('has no next income when none is pending', () => {
    const summary = summarizeDashboard(sections({}), TODAY);
    expect(summary.income).toEqual({ total: 0, next: null });
  });
});

describe('entryTransition', () => {
  const open = row({ id: 'open' });
  const paid = row({ id: 'paid', paid: true });
  const skipped = row({ id: 'skipped', skipped: true });

  it('flags a loose row that becomes paid as completed', () => {
    expect(entryTransition([open], 'open', true)).toBe('completed');
  });

  it('flags a paid loose row that is undone as reopened', () => {
    expect(entryTransition([paid], 'paid', false)).toBe('reopened');
  });

  it('flags a group only when its last pending member is resolved', () => {
    expect(entryTransition([open, paid], 'open', true)).toBe('completed');
    expect(entryTransition([open, row({ id: 'other' })], 'open', true)).toBeNull();
  });

  it('counts skipped members as resolved', () => {
    expect(entryTransition([open, skipped], 'open', true)).toBe('completed');
  });

  it('flags a completed group that gets a member reopened', () => {
    expect(entryTransition([paid, skipped], 'paid', false)).toBe('reopened');
  });
});
