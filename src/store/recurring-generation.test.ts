// Mocks first — same idiom as expenses.test.ts.
/* eslint-disable import/first */
const mockSetDoc = jest.fn();
const mockGetDocs = jest.fn();

jest.mock('@/lib/firebase/firestore', () => ({
  firestoreClient: {
    updateDoc: jest.fn(),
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
import { runRecurringGeneration } from './recurring-generation';
import { useRecurringExpensesStore } from './recurring-expenses';
import { useRecurringIncomesStore } from './recurring-incomes';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { RecurringExpense } from '@/types/firestore';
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
});

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 9, 1, 12) });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockSetDoc.mockReset();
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
