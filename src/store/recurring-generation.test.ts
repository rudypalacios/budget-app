// Mocks first — same idiom as expenses.test.ts.
/* eslint-disable import/first */
const mockSetDoc = jest.fn();
const mockUpdateDoc = jest.fn();
const mockGetDocs = jest.fn();

jest.mock('@/lib/firebase/firestore', () => ({
  firestoreClient: {
    updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
    deleteDoc: jest.fn(),
    setDoc: (...args: unknown[]) => mockSetDoc(...args),
    addDoc: jest.fn(),
    getDoc: jest.fn(),
    getDocs: (...args: unknown[]) => mockGetDocs(...args),
    batchUpdate: jest.fn(),
    subscribeDoc: jest.fn(),
    subscribeCollection: jest.fn().mockReturnValue(() => {}),
  },
}));

jest.mock('@/store/user-settings', () => ({
  useUserSettingsStore: { getState: () => ({ data: { trashRetentionDays: 30 } }) },
}));

jest.mock('@/store/session', () => ({
  useSessionStore: { getState: () => ({ uid: 'test-uid' }) },
}));

import { subscribeExpenses } from './expenses';
import { subscribeIncomes } from './incomes';
import { runRecurringGeneration } from './recurring-generation';
import { subscribeRecurringExpenses, useRecurringExpensesStore } from './recurring-expenses';
import { subscribeRecurringIncomes, useRecurringIncomesStore } from './recurring-incomes';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { RecurringExpense, RecurringIncome } from '@/types/firestore';
/* eslint-enable import/first */

// Plain Date objects stand in for Timestamps (only .toDate() is read here).
function timestamp(date: Date) {
  return { toDate: () => date };
}

function definition(id: string, extra: Record<string, unknown> = {}): WithId<RecurringExpense> {
  return {
    id,
    name: id,
    categoryId: 'cat',
    currency: 'GTQ',
    exchangeRateToDefault: 1,
    amount: 100,
    dueDay: 5,
    startDate: timestamp(new Date(2026, 9, 1)),
    lifecycleState: 'active',
    recurringGroupId: null,
    ...extra,
  } as unknown as WithId<RecurringExpense>;
}

beforeAll(() => {
  subscribeExpenses('test-uid');
  subscribeIncomes('test-uid');
  subscribeRecurringExpenses('test-uid');
  subscribeRecurringIncomes('test-uid');
});

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 9, 1, 12) });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockSetDoc.mockReset();
  mockUpdateDoc.mockReset();
  mockGetDocs.mockReset().mockResolvedValue([]);
  useRecurringIncomesStore.setState({ items: [] });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('runRecurringGeneration', () => {
  it('writes recurringGroupId: null for a pre-Stage-18 definition that has no such field', async () => {
    const legacy = definition('legacy');
    delete (legacy as Partial<RecurringExpense>).recurringGroupId;
    useRecurringExpensesStore.setState({ items: [legacy] });

    await runRecurringGeneration('test-uid');

    expect(mockSetDoc).toHaveBeenCalledWith(
      'users/test-uid/expenses/legacy_2026-10',
      expect.objectContaining({ recurringGroupId: null }),
    );
  });

  it('keeps generating the remaining definitions when one of them fails', async () => {
    useRecurringExpensesStore.setState({ items: [definition('broken'), definition('fine')] });
    mockSetDoc.mockImplementation((path: string) =>
      path.includes('broken') ? Promise.reject(new Error('invalid data')) : Promise.resolve(),
    );

    await runRecurringGeneration('test-uid');

    expect(mockSetDoc).toHaveBeenCalledWith(
      'users/test-uid/expenses/fine_2026-10',
      expect.objectContaining({ recurringExpenseId: 'fine' }),
    );
  });
});

function incomeDefinition(
  id: string,
  extra: Record<string, unknown> = {},
): WithId<RecurringIncome> {
  return {
    id,
    name: id,
    categoryId: 'cat',
    currency: 'GTQ',
    exchangeRateToDefault: 1,
    amount: 100,
    startDate: timestamp(new Date(2026, 8, 1)),
    frequency: 'monthly',
    dayOfMonth: 5,
    anchorDate: null,
    lifecycleState: 'active',
    ...extra,
  } as unknown as WithId<RecurringIncome>;
}

describe('runRecurringGeneration — recurring income end', () => {
  const archivedUpdate = expect.objectContaining({ lifecycleState: 'archived' });

  // Expense definitions left over from the tests above would generate too.
  beforeEach(() => {
    useRecurringExpensesStore.setState({ items: [] });
  });

  it('generates a definition from before the redesign, which has no end fields', async () => {
    useRecurringIncomesStore.setState({ items: [incomeDefinition('legacy')] });

    await runRecurringGeneration('test-uid');

    expect(mockSetDoc).toHaveBeenCalledWith(
      'users/test-uid/incomes/legacy_2026-10-05',
      expect.objectContaining({ recurringIncomeId: 'legacy' }),
    );
    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });

  it('archives a count-limited definition once its last payment is generated', async () => {
    const limited = incomeDefinition('limited', {
      recurrenceEnd: { type: 'count', count: 2, from: timestamp(new Date(2026, 8, 1)) },
    });
    useRecurringIncomesStore.setState({ items: [limited] });
    // September's payment already exists, so this run adds October's — the 2nd.
    mockGetDocs.mockResolvedValue([{ date: timestamp(new Date(2026, 8, 5)) }]);

    await runRecurringGeneration('test-uid');

    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    expect(mockSetDoc).toHaveBeenCalledWith(
      'users/test-uid/incomes/limited_2026-10-05',
      expect.anything(),
    );
    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringIncomes/limited',
      archivedUpdate,
    );
  });

  it('keeps a count-limited definition active while payments remain', async () => {
    const limited = incomeDefinition('limited', {
      recurrenceEnd: { type: 'count', count: 3, from: timestamp(new Date(2026, 8, 1)) },
    });
    useRecurringIncomesStore.setState({ items: [limited] });
    mockGetDocs.mockResolvedValue([{ date: timestamp(new Date(2026, 8, 5)) }]);

    await runRecurringGeneration('test-uid');

    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });

  it('writes nothing past the last month and archives the definition', async () => {
    const ended = incomeDefinition('ended', {
      recurrenceEnd: { type: 'lastMonth', lastMonth: timestamp(new Date(2026, 8, 1)) },
    });
    useRecurringIncomesStore.setState({ items: [ended] });
    mockGetDocs.mockResolvedValue([{ date: timestamp(new Date(2026, 8, 5)) }]);

    await runRecurringGeneration('test-uid');

    expect(mockSetDoc).not.toHaveBeenCalled();
    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringIncomes/ended',
      archivedUpdate,
    );
  });
});

describe('runRecurringGeneration — recurring expense rules', () => {
  beforeEach(() => {
    useRecurringExpensesStore.setState({ items: [] });
  });

  it('writes nothing past the last month and archives the expense', async () => {
    const ended = definition('ended', {
      recurrenceEnd: { type: 'lastMonth', lastMonth: timestamp(new Date(2026, 8, 1)) },
    });
    useRecurringExpensesStore.setState({ items: [ended] });
    mockGetDocs.mockResolvedValue([{ date: timestamp(new Date(2026, 8, 5)) }]);

    await runRecurringGeneration('test-uid');

    expect(mockSetDoc).not.toHaveBeenCalled();
    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/ended',
      expect.objectContaining({ lifecycleState: 'archived' }),
    );
  });

  it('writes the last payment of a count and then archives the expense', async () => {
    const last = definition('last', {
      startDate: timestamp(new Date(2026, 8, 1)),
      recurrenceEnd: { type: 'count', count: 2, from: timestamp(new Date(2026, 8, 1)) },
    });
    useRecurringExpensesStore.setState({ items: [last] });
    mockGetDocs.mockResolvedValue([{ date: timestamp(new Date(2026, 8, 5)) }]);

    await runRecurringGeneration('test-uid');

    expect(mockSetDoc).toHaveBeenCalledWith(
      'users/test-uid/expenses/last_2026-10',
      expect.objectContaining({ recurringExpenseId: 'last' }),
    );
    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/last',
      expect.objectContaining({ lifecycleState: 'archived' }),
    );
  });

  it('keeps an expense with payments left active', async () => {
    const limited = definition('limited', {
      startDate: timestamp(new Date(2026, 8, 1)),
      recurrenceEnd: { type: 'count', count: 3, from: timestamp(new Date(2026, 8, 1)) },
    });
    useRecurringExpensesStore.setState({ items: [limited] });
    mockGetDocs.mockResolvedValue([{ date: timestamp(new Date(2026, 8, 5)) }]);

    await runRecurringGeneration('test-uid');

    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });

  it("generates the statement remainder with its derived amount: total minus the group's others", async () => {
    useRecurringExpensesStore.setState({
      items: [
        definition('netflix', { amount: 150, recurringGroupId: 'card' }),
        definition('disney', { amount: 50, recurringGroupId: 'card' }),
        definition('rest', {
          amount: 0,
          recurringGroupId: 'card',
          isStatementRemainder: true,
          statementTotal: 1000,
        }),
      ],
    });

    await runRecurringGeneration('test-uid');

    expect(mockSetDoc).toHaveBeenCalledWith(
      'users/test-uid/expenses/rest_2026-10',
      expect.objectContaining({ budgetedAmount: 800, amountInDefaultCurrency: 800 }),
    );
  });
});
