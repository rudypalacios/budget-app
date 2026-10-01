import {
  currentMonthState,
  expectedRecurringIncome,
  occurrencesInMonth,
  openInstanceThisMonth,
  paymentWeekday,
} from '@/lib/income-list';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { IncomeRecord, RecurringIncome, Timestamp } from '@/types/firestore';

function ts(date: Date): Timestamp {
  return { toDate: () => date, toMillis: () => date.getTime() } as Timestamp;
}

type Fields = Pick<RecurringIncome, 'frequency' | 'dayOfMonth' | 'anchorDate' | 'startDate'>;

function monthly(day: number, start = new Date(2026, 0, 1)): Fields {
  return {
    frequency: 'monthly',
    dayOfMonth: day,
    anchorDate: null,
    startDate: ts(start),
  };
}

function every(frequency: 'weekly' | 'biweekly', anchor: Date): Fields {
  return {
    frequency,
    dayOfMonth: null,
    anchorDate: ts(anchor),
    startDate: ts(new Date(2026, 0, 1)),
  };
}

describe('occurrencesInMonth', () => {
  it('counts a monthly income once, whatever the day', () => {
    expect(occurrencesInMonth(monthly(31), new Date(2026, 1, 10))).toBe(1);
  });

  it('counts none before a monthly income starts', () => {
    expect(occurrencesInMonth(monthly(15, new Date(2026, 5, 1)), new Date(2026, 4, 10))).toBe(0);
  });

  it('counts a weekly income 4 or 5 times depending on the month', () => {
    // Thursdays: Sep 2026 has 3, 10, 17, 24; Oct 2026 has 1, 8, 15, 22, 29.
    const thursdays = every('weekly', new Date(2026, 8, 3));
    expect(occurrencesInMonth(thursdays, new Date(2026, 8, 15))).toBe(4);
    expect(occurrencesInMonth(thursdays, new Date(2026, 9, 15))).toBe(5);
  });

  it('keeps a biweekly income on its own every-other-week rhythm', () => {
    // From Sep 3: Sep 3, 17; Oct 1, 15, 29; Nov 12, 26.
    const biweekly = every('biweekly', new Date(2026, 8, 3));
    expect(occurrencesInMonth(biweekly, new Date(2026, 8, 20))).toBe(2);
    expect(occurrencesInMonth(biweekly, new Date(2026, 9, 20))).toBe(3);
    expect(occurrencesInMonth(biweekly, new Date(2026, 10, 20))).toBe(2);
  });

  it('counts none in a month before its first payment', () => {
    expect(occurrencesInMonth(every('weekly', new Date(2026, 8, 3)), new Date(2026, 7, 15))).toBe(
      0,
    );
  });
});

describe('expectedRecurringIncome', () => {
  it('adds amount × stored rate × occurrences for each definition', () => {
    const definitions = [
      { ...monthly(30), amount: 1000, exchangeRateToDefault: 1 },
      { ...every('weekly', new Date(2026, 8, 3)), amount: 50, exchangeRateToDefault: 8 },
    ];
    // Sep 2026: 1000 + 50 × 8 × 4 weeks.
    expect(expectedRecurringIncome(definitions, new Date(2026, 8, 15))).toBe(2600);
  });

  it('is 0 with no definitions', () => {
    expect(expectedRecurringIncome([], new Date(2026, 8, 15))).toBe(0);
  });
});

describe('paymentWeekday', () => {
  it('uses the anchor date, falling back to the start date', () => {
    expect(paymentWeekday(every('weekly', new Date(2026, 8, 3)))).toBe(4); // Thursday
    expect(paymentWeekday(monthly(15, new Date(2026, 8, 7)))).toBe(1); // Monday
  });
});

describe('openInstanceThisMonth', () => {
  const reference = new Date(2026, 8, 20);

  function instance(
    overrides: Partial<{
      id: string;
      recurringIncomeId: string;
      paid: boolean;
      skipped: boolean;
      lifecycleState: 'active' | 'archived' | 'trashed';
      date: Date;
    }> = {},
  ): WithId<IncomeRecord> {
    const { date = new Date(2026, 8, 30), ...rest } = overrides;
    return {
      id: 'i1',
      kind: 'recurringInstance',
      recurringIncomeId: 'd1',
      paid: false,
      skipped: false,
      lifecycleState: 'active',
      date: ts(date),
      ...rest,
    } as unknown as WithId<IncomeRecord>;
  }

  it('finds this month’s unreceived, unskipped instance of the definition', () => {
    expect(openInstanceThisMonth('d1', [instance()], reference)?.id).toBe('i1');
  });

  it('ignores received, skipped, archived or trashed instances', () => {
    expect(openInstanceThisMonth('d1', [instance({ paid: true })], reference)).toBeUndefined();
    expect(openInstanceThisMonth('d1', [instance({ skipped: true })], reference)).toBeUndefined();
    expect(
      openInstanceThisMonth('d1', [instance({ lifecycleState: 'archived' })], reference),
    ).toBeUndefined();
    expect(
      openInstanceThisMonth('d1', [instance({ lifecycleState: 'trashed' })], reference),
    ).toBeUndefined();
  });

  it('ignores other definitions and other months', () => {
    expect(
      openInstanceThisMonth('d1', [instance({ recurringIncomeId: 'd2' })], reference),
    ).toBeUndefined();
    expect(
      openInstanceThisMonth('d1', [instance({ date: new Date(2026, 9, 1) })], reference),
    ).toBeUndefined();
  });

  it('ignores one-time income', () => {
    const oneTime = { ...instance(), kind: 'oneTime', recurringIncomeId: null };
    expect(
      openInstanceThisMonth('d1', [oneTime as unknown as WithId<IncomeRecord>], reference),
    ).toBeUndefined();
  });
});

describe('currentMonthState', () => {
  const reference = new Date(2026, 8, 20);

  function instance(overrides: Record<string, unknown> = {}): WithId<IncomeRecord> {
    return {
      id: 'i1',
      kind: 'recurringInstance',
      recurringIncomeId: 'd1',
      paid: false,
      skipped: false,
      lifecycleState: 'active',
      date: ts(new Date(2026, 8, 30)),
      ...overrides,
    } as unknown as WithId<IncomeRecord>;
  }

  it('is open while a payment is pending', () => {
    expect(currentMonthState('d1', [instance()], reference)).toBe('open');
  });

  it('is open when some weekly payments are received and others pending', () => {
    expect(
      currentMonthState(
        'd1',
        [instance({ id: 'a', paid: true }), instance({ id: 'b' })],
        reference,
      ),
    ).toBe('open');
  });

  it('is received when every payment of the month is received', () => {
    expect(currentMonthState('d1', [instance({ paid: true })], reference)).toBe('received');
  });

  it('is skipped when the month’s payment was skipped', () => {
    expect(currentMonthState('d1', [instance({ skipped: true })], reference)).toBe('skipped');
  });

  it('is none without a payment this month', () => {
    expect(currentMonthState('d1', [], reference)).toBe('none');
    expect(currentMonthState('d1', [instance({ date: ts(new Date(2026, 9, 1)) })], reference)).toBe(
      'none',
    );
  });
});
