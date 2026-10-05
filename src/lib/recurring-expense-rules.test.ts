import {
  BLANK_RECURRING_RULES,
  endForEditedDefinition,
  endForNewDefinition,
  rulesFromDefinition,
  summarizeRecurrenceEnd,
  validateRecurringRules,
  type RecurringRulesValues,
} from './recurring-expense-rules';
import type { Timestamp } from '@/types/firestore';

const NOW = new Date(2026, 9, 3); // 3 Oct 2026

function rules(overrides: Partial<RecurringRulesValues>): RecurringRulesValues {
  return { ...BLANK_RECURRING_RULES, ...overrides };
}

function context(overrides: Partial<{ groupId: string | null; takenBy: string | null }> = {}) {
  return { groupId: 'g1', takenBy: null, now: NOW, ...overrides };
}

function ts(date: Date): Timestamp {
  return { toDate: () => date, toMillis: () => date.getTime() } as unknown as Timestamp;
}

describe('validateRecurringRules', () => {
  it('accepts the blank rules', () => {
    expect(validateRecurringRules(BLANK_RECURRING_RULES, context({ groupId: null }))).toBeNull();
  });

  it('needs a whole number of payments, 1 or more', () => {
    expect(validateRecurringRules(rules({ endType: 'count', endCount: '' }), context())).toBe(
      'countInvalid',
    );
    expect(validateRecurringRules(rules({ endType: 'count', endCount: '0' }), context())).toBe(
      'countInvalid',
    );
    expect(validateRecurringRules(rules({ endType: 'count', endCount: '2.5' }), context())).toBe(
      'countInvalid',
    );
    expect(
      validateRecurringRules(rules({ endType: 'count', endCount: '1' }), context()),
    ).toBeNull();
  });

  it('needs a last month that is not before this month', () => {
    expect(validateRecurringRules(rules({ endType: 'lastMonth' }), context())).toBe(
      'endMonthInvalid',
    );
    expect(
      validateRecurringRules(
        rules({ endType: 'lastMonth', endMonth: new Date(2026, 8, 1) }),
        context(),
      ),
    ).toBe('endBeforeStart');
    expect(
      validateRecurringRules(
        rules({ endType: 'lastMonth', endMonth: new Date(2026, 9, 20) }),
        context(),
      ),
    ).toBeNull();
  });

  it('lets the remainder exist only with a group, and one per group', () => {
    const remainder = rules({ isStatementRemainder: true });

    expect(validateRecurringRules(remainder, context({ groupId: null }))).toBe(
      'remainderNeedsGroup',
    );
    expect(validateRecurringRules(remainder, context({ takenBy: 'Comida' }))).toBe(
      'remainderTaken',
    );
    expect(validateRecurringRules(remainder, context())).toBeNull();
  });
});

describe('rulesFromDefinition', () => {
  const base = { dueDay: 25, startDate: ts(new Date(2026, 5, 1)) };

  it('reads an older definition without the new fields as plain', () => {
    expect(rulesFromDefinition(base, NOW)).toEqual(BLANK_RECURRING_RULES);
  });

  it('shows the payments left of a count, not its total', () => {
    const end = {
      type: 'count' as const,
      count: 8,
      from: ts(new Date(2026, 5, 1)),
    };

    // Jun–Oct (5 payments) already generated → 3 of the 8 are left.
    expect(rulesFromDefinition({ ...base, recurrenceEnd: end }, NOW)).toMatchObject({
      endType: 'count',
      endCount: '3',
    });
  });

  it('carries a last-month end and the flags', () => {
    const lastMonth = new Date(2026, 11, 1);

    expect(
      rulesFromDefinition(
        {
          ...base,
          fixedAmount: true,
          isStatementRemainder: true,
          recurrenceEnd: { type: 'lastMonth', lastMonth: ts(lastMonth) },
        },
        NOW,
      ),
    ).toEqual({
      fixedAmount: true,
      isStatementRemainder: true,
      endType: 'lastMonth',
      endCount: '',
      endMonth: lastMonth,
    });
  });
});

describe('endForNewDefinition', () => {
  it('starts an N-payment count at the first day of the month it first pays', () => {
    expect(endForNewDefinition(rules({ endType: 'count', endCount: '3' }), NOW)).toEqual({
      type: 'count',
      count: 3,
      from: new Date(2026, 9, 1),
    });
  });

  it('is null when it never ends', () => {
    expect(endForNewDefinition(BLANK_RECURRING_RULES, NOW)).toBeNull();
  });
});

describe('endForEditedDefinition', () => {
  const stored = { type: 'count' as const, count: 8, from: new Date(2026, 5, 1) };

  it('keeps the stored count when "payments left" was not touched', () => {
    const edited = rules({ endType: 'count', endCount: '3' });

    expect(endForEditedDefinition(edited, stored, '3', NOW)).toBe(stored);
  });

  it('starts a newly typed count next month', () => {
    const edited = rules({ endType: 'count', endCount: '5' });

    expect(endForEditedDefinition(edited, stored, '3', NOW)).toEqual({
      type: 'count',
      count: 5,
      from: new Date(2026, 10, 1),
    });
  });

  it('clears the end when switched to never', () => {
    expect(endForEditedDefinition(BLANK_RECURRING_RULES, stored, '3', NOW)).toBeNull();
  });
});

describe('summarizeRecurrenceEnd', () => {
  const base = { dueDay: 25, startDate: ts(new Date(2026, 5, 1)) };

  it('is null when it never ends', () => {
    expect(summarizeRecurrenceEnd({ ...base, recurrenceEnd: null }, NOW)).toBeNull();
    expect(summarizeRecurrenceEnd(base, NOW)).toBeNull();
  });

  it('names the last month of a date-limited expense', () => {
    const lastMonth = new Date(2026, 11, 1);

    expect(
      summarizeRecurrenceEnd(
        { ...base, recurrenceEnd: { type: 'lastMonth', lastMonth: ts(lastMonth) } },
        NOW,
      ),
    ).toEqual({ type: 'lastMonth', month: lastMonth });
  });

  it('counts the payments left of a count-limited expense', () => {
    const end = { type: 'count' as const, count: 8, from: ts(new Date(2026, 5, 1)) };

    expect(summarizeRecurrenceEnd({ ...base, recurrenceEnd: end }, NOW)).toEqual({
      type: 'paymentsLeft',
      count: 3,
    });
  });
});
