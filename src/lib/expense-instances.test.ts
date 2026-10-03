import {
  changesPayments,
  currentMonthState,
  instancePatchFor,
  openInstanceThisMonth,
} from './expense-instances';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { ExpenseRecord } from '@/types/firestore';

const NOW = new Date(2026, 9, 3);

function ts(date: Date) {
  return { toDate: () => date };
}

function instance(overrides: Record<string, unknown> = {}): WithId<ExpenseRecord> {
  return {
    id: 'i1',
    kind: 'recurringInstance',
    recurringExpenseId: 'def',
    date: ts(new Date(2026, 9, 25)),
    paid: false,
    skipped: false,
    lifecycleState: 'active',
    ...overrides,
  } as unknown as WithId<ExpenseRecord>;
}

describe('openInstanceThisMonth', () => {
  it('finds this month\'s unpaid, unskipped, active instance of the definition', () => {
    expect(openInstanceThisMonth('def', [instance()], NOW)?.id).toBe('i1');
  });

  it.each([
    ['paid', { paid: true }],
    ['skipped', { skipped: true }],
    ['archived', { lifecycleState: 'archived' }],
    ['another month', { date: ts(new Date(2026, 8, 25)) }],
    ['another definition', { recurringExpenseId: 'other' }],
    ['a one-time expense', { kind: 'oneTime', recurringExpenseId: null }],
  ])('ignores an instance that is %s', (_label, overrides) => {
    expect(openInstanceThisMonth('def', [instance(overrides)], NOW)).toBeUndefined();
  });
});

describe('currentMonthState', () => {
  it('is open while an instance can still take the change', () => {
    expect(currentMonthState('def', [instance()], NOW)).toBe('open');
  });

  it('is paid when this month\'s instance is paid', () => {
    expect(currentMonthState('def', [instance({ paid: true })], NOW)).toBe('paid');
  });

  it('is skipped when this month\'s instance is skipped', () => {
    expect(currentMonthState('def', [instance({ skipped: true })], NOW)).toBe('skipped');
  });

  it('is none when nothing was generated this month', () => {
    expect(currentMonthState('def', [], NOW)).toBe('none');
    expect(
      currentMonthState('def', [instance({ date: ts(new Date(2026, 8, 25)) })], NOW),
    ).toBe('none');
  });
});

describe('instancePatchFor', () => {
  const base = { exchangeRateToDefault: 7.75, date: new Date(2026, 9, 25) };
  const round2 = (value: number) => Math.round(value * 100) / 100;

  it('changes nothing when the edit leaves every field alone', () => {
    expect(instancePatchFor(base, {}, round2)).toEqual({});
  });

  it('sets the amount and converts it with the instance\'s own rate', () => {
    expect(instancePatchFor(base, { amount: 6.45 }, round2)).toEqual({
      amount: 6.45,
      amountInDefaultCurrency: 49.99,
    });
  });

  it('moves the due date within the month, clamped to its last day', () => {
    expect(instancePatchFor({ ...base, date: new Date(2026, 1, 10) }, { dueDay: 31 }, round2)).toEqual({
      date: new Date(2026, 1, 28),
    });
  });

  it('carries a group change, including clearing it', () => {
    expect(instancePatchFor(base, { recurringGroupId: 'g1' }, round2)).toEqual({
      recurringGroupId: 'g1',
    });
    expect(instancePatchFor(base, { recurringGroupId: null }, round2)).toEqual({
      recurringGroupId: null,
    });
  });
});

describe('changesPayments', () => {
  const before = { amount: 100, currency: 'GTQ', dueDay: 5, recurringGroupId: null };

  it('is false when nothing that affects a payment changed', () => {
    expect(changesPayments(before, { ...before })).toBe(false);
  });

  it.each([
    ['amount', { amount: 120 }],
    ['currency', { currency: 'USD' }],
    ['due day', { dueDay: 6 }],
    ['group', { recurringGroupId: 'g1' }],
  ])('is true when the %s changed', (_label, change) => {
    expect(changesPayments(before, { ...before, ...change })).toBe(true);
  });
});
