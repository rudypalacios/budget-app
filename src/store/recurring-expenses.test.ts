// Mocks first — same idiom as expenses.test.ts.
/* eslint-disable import/first */
const mockUpdateDoc = jest.fn();
const mockDeleteDoc = jest.fn();
const mockGetDocs = jest.fn();
const mockAddDoc = jest.fn();

jest.mock('@/lib/firebase/firestore', () => ({
  firestoreClient: {
    updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
    deleteDoc: (...args: unknown[]) => mockDeleteDoc(...args),
    setDoc: jest.fn(),
    addDoc: (...args: unknown[]) => mockAddDoc(...args),
    getDoc: jest.fn(),
    getDocs: (...args: unknown[]) => mockGetDocs(...args),
    batchUpdate: jest.fn(),
    subscribeDoc: jest.fn(),
    subscribeCollection: jest.fn().mockReturnValue(() => {}),
  },
}));

let mockTrashRetentionDays = 30;
jest.mock('@/store/user-settings', () => ({
  useUserSettingsStore: {
    getState: () => ({ data: { trashRetentionDays: mockTrashRetentionDays } }),
  },
}));

// Avoids pulling in the real session.ts -> @/lib/firebase/auth -> the native
// @react-native-firebase/app module (not available under Jest) — this file
// now imports recomputeBudgetRecommendation, which reads useSessionStore.
jest.mock('@/store/session', () => ({
  useSessionStore: { getState: () => ({ uid: 'test-uid' }) },
}));

import {
  acceptBudgetRecommendation,
  addRecurringExpense,
  archiveRecurringExpense,
  purgeRecurringExpense,
  recomputeBudgetRecommendation,
  restoreRecurringExpense,
  revertBudgetRecommendation,
  subscribeRecurringExpenses,
  trashRecurringExpense,
  updateRecurringExpense,
  useRecurringExpensesStore,
} from './recurring-expenses';
/* eslint-enable import/first */

const EMPTY_BUDGET_RECOMMENDATION = {
  rollingAverageAmount: null,
  sampleSize: 0,
  computedAt: null,
  suggestedBudgetedAmount: null,
  status: 'none' as const,
  dismissedAt: null,
  dismissedAtAverageAmount: null,
};

beforeAll(() => {
  subscribeRecurringExpenses('test-uid');
});

beforeEach(() => {
  mockAddDoc.mockClear();
  mockUpdateDoc.mockClear();
  mockDeleteDoc.mockClear();
  mockGetDocs.mockReset();
  mockTrashRetentionDays = 30;
  useRecurringExpensesStore.setState({
    items: [],
    isLoading: false,
    error: null,
    fromCache: false,
    hasPendingWrites: false,
  });
});

describe('archiveRecurringExpense', () => {
  it('sets lifecycleState to archived, which stops future generation (FR-4e, filtered in recurring-generation.ts)', async () => {
    await archiveRecurringExpense('r1');

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/r1',
      expect.objectContaining({ lifecycleState: 'archived' }),
    );
  });
});

describe('trashRecurringExpense', () => {
  it("captures the definition's current lifecycleState and reads trashRetentionDays from settings", async () => {
    useRecurringExpensesStore.setState({
      items: [{ id: 'r1', lifecycleState: 'active' } as never],
    });

    await trashRecurringExpense('r1');

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/r1',
      expect.objectContaining({ lifecycleState: 'trashed', trashedFromState: 'active' }),
    );
  });

  it('throws for an id that is not in the store', () => {
    expect(() => trashRecurringExpense('missing')).toThrow();
  });
});

describe('restoreRecurringExpense', () => {
  it('restores to trashedFromState and clears trash fields', async () => {
    useRecurringExpensesStore.setState({
      items: [
        {
          id: 'r1',
          lifecycleState: 'trashed',
          trashedFromState: 'active',
          archivedAt: null,
        } as never,
      ],
    });

    await restoreRecurringExpense('r1');

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/r1',
      expect.objectContaining({ lifecycleState: 'active', trashedFromState: null }),
    );
  });

  it('throws when the definition is not currently trashed', () => {
    useRecurringExpensesStore.setState({
      items: [{ id: 'r1', lifecycleState: 'active', trashedFromState: null } as never],
    });

    expect(() => restoreRecurringExpense('r1')).toThrow();
  });
});

describe('purgeRecurringExpense', () => {
  it('deletes the doc', async () => {
    await purgeRecurringExpense('r1');

    expect(mockDeleteDoc).toHaveBeenCalledWith('users/test-uid/recurringExpenses/r1');
  });
});

describe('recomputeBudgetRecommendation', () => {
  // Regression test for a live bug report: a $20 USD recurring bill
  // (exchangeRateToDefault 7.7, so ~Q154) was compared directly against its
  // rolling average in GTQ without converting first — diff ~Q135, wildly
  // over both drift thresholds, so it always flagged "pending" even though
  // Q154 vs a Q155.40 average is not real drift at all.
  it("converts a foreign-currency definition's amount before comparing against the rolling average", async () => {
    useRecurringExpensesStore.setState({
      items: [
        {
          id: 'r1',
          amount: 20,
          currency: 'USD',
          exchangeRateToDefault: 7.7, // amount in defaultCurrency: 154
          budgetRecommendation: EMPTY_BUDGET_RECOMMENDATION,
        } as never,
      ],
    });
    mockGetDocs.mockResolvedValue([
      { amountInDefaultCurrency: 155.4 },
      { amountInDefaultCurrency: 155.4 },
    ]);

    await recomputeBudgetRecommendation('r1');

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/r1',
      expect.objectContaining({
        budgetRecommendation: expect.objectContaining({ status: 'none' }),
      }),
    );
  });

  it('still flags real drift for a foreign-currency definition once converted', async () => {
    useRecurringExpensesStore.setState({
      items: [
        {
          id: 'r1',
          amount: 20,
          currency: 'USD',
          exchangeRateToDefault: 7.7, // amount in defaultCurrency: 154
          budgetRecommendation: EMPTY_BUDGET_RECOMMENDATION,
        } as never,
      ],
    });
    mockGetDocs.mockResolvedValue([
      { amountInDefaultCurrency: 400 },
      { amountInDefaultCurrency: 400 },
    ]);

    await recomputeBudgetRecommendation('r1');

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/r1',
      expect.objectContaining({
        budgetRecommendation: expect.objectContaining({
          status: 'pending',
          suggestedBudgetedAmount: 400,
        }),
      }),
    );
  });
});

describe('acceptBudgetRecommendation', () => {
  it("converts the accepted (defaultCurrency) figure back into the definition's own currency", async () => {
    useRecurringExpensesStore.setState({
      items: [
        {
          id: 'r1',
          amount: 20,
          currency: 'USD',
          exchangeRateToDefault: 7.7,
          budgetRecommendation: {
            ...EMPTY_BUDGET_RECOMMENDATION,
            status: 'pending',
            suggestedBudgetedAmount: 154,
          },
        } as never,
      ],
    });

    await acceptBudgetRecommendation('r1');

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/r1',
      expect.objectContaining({ amount: 20 }),
    );
  });
});

describe('revertBudgetRecommendation', () => {
  const pending = {
    ...EMPTY_BUDGET_RECOMMENDATION,
    status: 'pending' as const,
    rollingAverageAmount: 112,
    suggestedBudgetedAmount: 112,
  };
  const snapshot = { amount: 85, budgetRecommendation: pending };

  it('restores the pre-accept amount and recommendation', async () => {
    useRecurringExpensesStore.setState({
      items: [
        {
          id: 'r1',
          amount: 112,
          exchangeRateToDefault: 1,
          budgetRecommendation: { ...pending, status: 'accepted' },
        } as never,
      ],
    });

    await expect(revertBudgetRecommendation('r1', snapshot, 'accepted')).resolves.toBe(true);
    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/r1',
      expect.objectContaining({ amount: 85, budgetRecommendation: pending }),
    );
  });

  it('writes nothing when the definition moved on since the action', async () => {
    useRecurringExpensesStore.setState({
      items: [
        {
          id: 'r1',
          amount: 130,
          exchangeRateToDefault: 1,
          budgetRecommendation: { ...pending, status: 'accepted' },
        } as never,
      ],
    });

    await expect(revertBudgetRecommendation('r1', snapshot, 'accepted')).resolves.toBe(false);
    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });
});

describe('money rounding on save', () => {
  it('rounds a new definition\'s typed amount to two decimals', async () => {
    await addRecurringExpense({
      name: 'Netflix',
      categoryId: 'c1',
      amount: 149.9999,
      currency: 'GTQ',
      exchangeRateToDefault: 1,
      dueDay: 25,
      startDate: new Date(2026, 9, 1),
    });

    const [, doc] = mockAddDoc.mock.calls[0];
    expect(doc.amount).toBe(150);
  });

  it('rounds an edited amount but keeps the rate as it came', async () => {
    useRecurringExpensesStore.setState({
      items: [
        {
          id: 'r1',
          currency: 'USD',
          exchangeRateToDefault: 7.7712,
          budgetRecommendation: EMPTY_BUDGET_RECOMMENDATION,
        } as never,
      ],
    });
    mockGetDocs.mockResolvedValue([]);

    await updateRecurringExpense('r1', { amount: 6.454, exchangeRateToDefault: 7.7712 });

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/r1',
      expect.objectContaining({ amount: 6.45, exchangeRateToDefault: 7.7712 }),
    );
  });
});
