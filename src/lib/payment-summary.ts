import type { PaymentRow } from '@/lib/payments-dashboard';
import type { DashboardBucket, DashboardSections } from '@/lib/recurring-groups';

// Panel redesign (fase 1, RN-PAN-F4/F6/F7, panel-v4 prototype) — the figures
// the Dashboard shows next to its sections and in the summary strip, plus the
// relative due-date wording. Pure and clock-injected so it can be unit tested;
// the screen only formats and translates what comes back.

export type DueStatus =
  | { kind: 'overdue'; days: number }
  | { kind: 'today'; days: 0 }
  | { kind: 'upcoming'; days: number };

// Calendar days from `today` to `date`, ignoring the time of day. Compared
// through UTC midnights of the local Y/M/D so a daylight-saving change
// between the two dates can't turn "tomorrow" into 0 or 2 days.
function dayDifference(date: Date, today: Date): number {
  const dateDay = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const todayDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((dateDay - todayDay) / 86_400_000);
}

// RN-PAN-F4. `days` is always non-negative: how many days overdue, or how
// many days until due.
export function dueStatus(date: Date, today: Date): DueStatus {
  const difference = dayDifference(date, today);
  if (difference < 0) return { kind: 'overdue', days: -difference };
  if (difference === 0) return { kind: 'today', days: 0 };
  return { kind: 'upcoming', days: difference };
}

// A member still waiting to be paid/received: neither settled nor skipped.
// Skipped counts as resolved (RN-PAN-C2), so it never adds to any total.
function isPending(row: PaymentRow): boolean {
  return !row.paid && !row.skipped;
}

function bucketMembers(bucket: DashboardBucket): PaymentRow[] {
  return [...bucket.rows, ...bucket.groups.flatMap((group) => group.members)];
}

function bucketEntryCount(bucket: DashboardBucket): number {
  // Rows and groups, not members: a group is one entry (RN-PAN-F6).
  return bucket.rows.length + bucket.groups.length;
}

function sumDefaultCurrency(rows: PaymentRow[]): number {
  return rows.reduce((total, row) => total + row.amountInDefaultCurrency, 0);
}

export type SectionFigure = { count: number; total: number };

export type DashboardSummary = {
  overdue: SectionFigure;
  upcoming: SectionFigure;
  completed: SectionFigure;
  // Strip: everything still to pay, including a group's not-yet-due members
  // when the group itself sits under Overdue (RN-PAN-F7).
  toPay: number;
  income: {
    total: number;
    // Due status of the nearest pending income, or null when none is pending.
    next: DueStatus | null;
  };
};

export function summarizeDashboard(sections: DashboardSections, today: Date): DashboardSummary {
  const overdueMembers = bucketMembers(sections.overdue);
  const upcomingMembers = bucketMembers(sections.upcoming);
  const completedMembers = bucketMembers(sections.completed);

  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const pendingExpenses = (rows: PaymentRow[]) =>
    rows.filter((row) => row.direction === 'expense' && isPending(row));

  // Under Overdue only what is actually overdue counts: a group there can
  // also hold members that are not due yet, and the header says "overdue".
  const overdueTotal = sumDefaultCurrency(
    pendingExpenses(overdueMembers).filter((row) => row.date < startOfToday),
  );
  const upcomingTotal = sumDefaultCurrency(pendingExpenses(upcomingMembers));
  const completedTotal = sumDefaultCurrency(
    completedMembers.filter((row) => row.direction === 'expense' && row.paid),
  );

  const openMembers = [...overdueMembers, ...upcomingMembers];
  const toPay = sumDefaultCurrency(pendingExpenses(openMembers));

  const pendingIncomes = openMembers.filter((row) => row.direction === 'income' && isPending(row));
  const nearestIncome = pendingIncomes.reduce<PaymentRow | null>(
    (nearest, row) => (nearest === null || row.date < nearest.date ? row : nearest),
    null,
  );

  return {
    overdue: { count: bucketEntryCount(sections.overdue), total: overdueTotal },
    upcoming: { count: bucketEntryCount(sections.upcoming), total: upcomingTotal },
    completed: { count: bucketEntryCount(sections.completed), total: completedTotal },
    toPay,
    income: {
      total: sumDefaultCurrency(pendingIncomes),
      next: nearestIncome ? dueStatus(nearestIncome.date, today) : null,
    },
  };
}

export type EntryTransition = 'completed' | 'reopened' | null;

// Whether changing one member's resolved state moves its entry (a loose row,
// or a whole group) into or out of Completados — what drives the "X pasó a
// Completados" / "X volvió a pendientes" message line.
export function entryTransition(
  members: PaymentRow[],
  changedId: string,
  nextResolved: boolean,
): EntryTransition {
  const resolvedBefore = members.every((member) => !isPending(member));
  const resolvedAfter = members.every((member) =>
    member.id === changedId ? nextResolved : !isPending(member),
  );
  if (!resolvedBefore && resolvedAfter) return 'completed';
  if (resolvedBefore && !resolvedAfter) return 'reopened';
  return null;
}

// What the Panel's group header shows, all worked out from the group's
// members for the current month (RN-PAN-D1/D3/F5): a group has no state of
// its own.
export type GroupStatusSummary =
  // One due date among the open members (or none overdue/due today): just
  // the nearest one, worded like a loose row.
  | { kind: 'nearest'; status: DueStatus; date: Date }
  // Several dates with something overdue or due today: a count per state.
  | { kind: 'mixed'; overdue: number; today: number; upcoming: number };

export type GroupSummary = {
  // Skipped members left out (RN-PAN-C2).
  total: number;
  pending: number;
  paidCount: number;
  skippedCount: number;
  // The "M" of "N of M paid": members that are not skipped.
  countedMembers: number;
  // Members still to pay (neither paid nor skipped).
  openCount: number;
  // Only while some members are paid and others still open.
  progressPercent: number | null;
  isCompleted: boolean;
  isOverdue: boolean;
  // Null when nothing is open.
  status: GroupStatusSummary | null;
};

export function summarizeGroup(members: PaymentRow[], today: Date): GroupSummary {
  const counted = members.filter((member) => !member.skipped);
  const open = members.filter(isPending);
  const paidCount = counted.filter((member) => member.paid).length;
  const total = sumDefaultCurrency(counted);
  const pending = sumDefaultCurrency(open);

  const statuses = open.map((member) => dueStatus(member.date, today));
  const overdue = statuses.filter((status) => status.kind === 'overdue').length;
  const dueToday = statuses.filter((status) => status.kind === 'today').length;
  const upcoming = statuses.length - overdue - dueToday;
  const distinctDates = new Set(statuses.map((status) => `${status.kind}:${status.days}`)).size;

  let status: GroupStatusSummary | null = null;
  if (statuses.length > 0) {
    // RN-PAN-F5: a single date, or nothing overdue/due today, reads as the
    // nearest one; otherwise a count per state.
    status =
      distinctDates <= 1 || (overdue === 0 && dueToday === 0)
        ? nearestStatus(open, today)
        : { kind: 'mixed', overdue, today: dueToday, upcoming };
  }

  return {
    total,
    pending,
    paidCount,
    skippedCount: members.length - counted.length,
    countedMembers: counted.length,
    openCount: open.length,
    progressPercent:
      paidCount > 0 && open.length > 0 && total > 0
        ? Math.round(((total - pending) / total) * 100)
        : null,
    isCompleted: open.length === 0,
    isOverdue: overdue > 0,
    status,
  };
}

function nearestStatus(open: PaymentRow[], today: Date): GroupStatusSummary {
  const nearest = open.reduce((best, member) => (member.date < best.date ? member : best));
  return { kind: 'nearest', status: dueStatus(nearest.date, today), date: nearest.date };
}

// Whether paying `paidIds` (several members at once, e.g. a whole group)
// leaves the entry with nothing pending — what "moved to Completed" means
// when more than one member changes in a single action.
export function completesEntry(members: PaymentRow[], paidIds: ReadonlySet<string>): boolean {
  const wasPending = members.some(isPending);
  return wasPending && members.every((member) => !isPending(member) || paidIds.has(member.id));
}
