import {
  buildRecurrenceEnd,
  changesPayments,
  newDefinitionCountStart,
  startDateFor,
  validateOneTimeIncomeForm,
  validateRecurringIncomeForm,
  type RecurringIncomeFormInput,
} from '@/lib/income-form';

const now = new Date(2026, 8, 20); // Sep 20, 2026

const valid: RecurringIncomeFormInput = {
  name: 'Salary',
  categoryId: 'cat',
  amount: '1500',
  frequency: 'monthly',
  dayOfMonth: '30',
  anchorDate: null,
  endType: 'never',
  endCount: '',
  endMonth: null,
  start: 'thisMonth',
};

const validate = (
  patch: Partial<RecurringIncomeFormInput>,
  isNew = true,
  initialEndCount?: string,
) => validateRecurringIncomeForm({ ...valid, ...patch }, { isNew, now, initialEndCount });

describe('validateRecurringIncomeForm', () => {
  it('accepts a complete monthly income', () => {
    expect(validate({})).toBeNull();
  });

  it('requires a name, a category and an amount above 0', () => {
    expect(validate({ name: '  ' })).toBe('nameRequired');
    expect(validate({ categoryId: '' })).toBe('categoryRequired');
    expect(validate({ amount: '' })).toBe('amountInvalid');
    expect(validate({ amount: '0' })).toBe('amountInvalid');
    expect(validate({ amount: '-5' })).toBe('amountInvalid');
  });

  it('requires a day 1–31 for a monthly income', () => {
    expect(validate({ dayOfMonth: '' })).toBe('dayInvalid');
    expect(validate({ dayOfMonth: '0' })).toBe('dayInvalid');
    expect(validate({ dayOfMonth: '32' })).toBe('dayInvalid');
    expect(validate({ dayOfMonth: '1.5' })).toBe('dayInvalid');
    expect(validate({ dayOfMonth: '31' })).toBeNull();
  });

  it('requires the date of one payment for weekly and biweekly incomes', () => {
    expect(validate({ frequency: 'weekly', dayOfMonth: '', anchorDate: null })).toBe(
      'anchorInvalid',
    );
    expect(validate({ frequency: 'biweekly', dayOfMonth: '', anchorDate: now })).toBeNull();
  });

  it('requires a typed payment count of 2 or more', () => {
    expect(validate({ endType: 'count', endCount: '' })).toBe('countInvalid');
    expect(validate({ endType: 'count', endCount: '1' })).toBe('countInvalid');
    expect(validate({ endType: 'count', endCount: '2.5' })).toBe('countInvalid');
    expect(validate({ endType: 'count', endCount: '2' })).toBeNull();
  });

  it('lets an edit keep the "payments left" it opened with, even a last 1', () => {
    expect(validate({ endType: 'count', endCount: '1' }, false, '1')).toBeNull();
    expect(validate({ endType: 'count', endCount: '1' }, false, '3')).toBe('countInvalid');
  });

  it('requires a last month, not before the first payment', () => {
    expect(validate({ endType: 'lastMonth', endMonth: null })).toBe('endMonthInvalid');
    expect(validate({ endType: 'lastMonth', endMonth: new Date(2026, 7, 10) })).toBe(
      'endBeforeStart',
    );
    expect(validate({ endType: 'lastMonth', endMonth: new Date(2026, 8, 1) })).toBeNull();
  });

  it('measures a new income’s last month from when it starts', () => {
    const lastMonth = new Date(2026, 8, 15); // September
    expect(validate({ endType: 'lastMonth', endMonth: lastMonth, start: 'thisMonth' })).toBeNull();
    expect(validate({ endType: 'lastMonth', endMonth: lastMonth, start: 'nextMonth' })).toBe(
      'endBeforeStart',
    );
  });
});

describe('startDateFor', () => {
  it('is today for this month and the first of next month otherwise', () => {
    expect(startDateFor('thisMonth', new Date(2026, 8, 20, 15))).toEqual(new Date(2026, 8, 20));
    expect(startDateFor('nextMonth', new Date(2026, 11, 20))).toEqual(new Date(2027, 0, 1));
  });
});

describe('buildRecurrenceEnd', () => {
  const countFrom = new Date(2026, 8, 1);

  it('is null when it never ends', () => {
    expect(buildRecurrenceEnd(valid, countFrom)).toBeNull();
  });

  it('builds a count from the given start', () => {
    expect(buildRecurrenceEnd({ ...valid, endType: 'count', endCount: '6' }, countFrom)).toEqual({
      type: 'count',
      count: 6,
      from: countFrom,
    });
  });

  it('keeps only the month of a last month', () => {
    expect(
      buildRecurrenceEnd(
        { ...valid, endType: 'lastMonth', endMonth: new Date(2026, 10, 18) },
        countFrom,
      ),
    ).toEqual({ type: 'lastMonth', lastMonth: new Date(2026, 10, 1) });
  });
});

describe('newDefinitionCountStart', () => {
  it('counts a monthly income from the first of the starting month', () => {
    expect(newDefinitionCountStart('monthly', 'thisMonth', new Date(2026, 8, 20))).toEqual(
      new Date(2026, 8, 1),
    );
  });

  it('counts a weekly income from the day it starts', () => {
    expect(newDefinitionCountStart('weekly', 'thisMonth', new Date(2026, 8, 20))).toEqual(
      new Date(2026, 8, 20),
    );
    expect(newDefinitionCountStart('weekly', 'nextMonth', new Date(2026, 8, 20))).toEqual(
      new Date(2026, 9, 1),
    );
  });
});

describe('changesPayments', () => {
  const base = {
    amount: 100,
    currency: 'GTQ',
    frequency: 'monthly',
    dayOfMonth: 15 as number | null,
    anchorTime: null as number | null,
  };

  it('is false when nothing that affects payments changed', () => {
    expect(changesPayments(base, { ...base })).toBe(false);
  });

  it.each([
    { amount: 120 },
    { currency: 'USD' },
    { frequency: 'weekly' },
    { dayOfMonth: 20 },
    { anchorTime: 5 },
  ])('is true when %p changed', (patch) => {
    expect(changesPayments(base, { ...base, ...patch })).toBe(true);
  });
});

describe('validateOneTimeIncomeForm', () => {
  const valid = { name: 'Bono', categoryId: 'cat', amount: '800', date: new Date(2026, 9, 10) };

  it('accepts a complete one-time income', () => {
    expect(validateOneTimeIncomeForm(valid, { requireDate: true })).toBeNull();
  });

  it('requires, in order, a name, a category, an amount above 0 and a date', () => {
    expect(validateOneTimeIncomeForm({ ...valid, name: ' ' }, { requireDate: true })).toBe(
      'nameRequired',
    );
    expect(validateOneTimeIncomeForm({ ...valid, categoryId: '' }, { requireDate: true })).toBe(
      'categoryRequired',
    );
    expect(validateOneTimeIncomeForm({ ...valid, amount: '0' }, { requireDate: true })).toBe(
      'amountInvalid',
    );
    expect(validateOneTimeIncomeForm({ ...valid, amount: '' }, { requireDate: true })).toBe(
      'amountInvalid',
    );
    expect(validateOneTimeIncomeForm({ ...valid, date: null }, { requireDate: true })).toBe(
      'dateRequired',
    );
  });

  it('does not ask for a date when the payment’s date comes from a schedule', () => {
    expect(validateOneTimeIncomeForm({ ...valid, date: null }, { requireDate: false })).toBeNull();
  });
});
