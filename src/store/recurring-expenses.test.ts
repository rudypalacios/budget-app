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
  mockGetDocs.mockReset();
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

describe('statement remainder recommendation', () => {
  function pastPayment(monthsAgo: number, amount: number) {
    const now = new Date();
    const paidDate = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 10);
    return {
      lifecycleState: 'active',
      paidDate: { toDate: () => paidDate },
      amountInDefaultCurrency: amount,
    };
  }

  const remainder = {
    id: 'rem',
    amount: 0,
    currency: 'GTQ',
    exchangeRateToDefault: 1,
    isStatementRemainder: true,
    statementTotal: 5000,
    recurringGroupId: 'g1',
    lifecycleState: 'active',
    budgetRecommendation: EMPTY_BUDGET_RECOMMENDATION,
  };

  beforeEach(() => {
    mockUpdateDoc.mockClear();
    mockGetDocs.mockReset();
  });

  it("compares the statement total with the group's real monthly totals", async () => {
    useRecurringExpensesStore.setState({ items: [remainder as never] });
    // Two closed months of Q7,000 each (two payments in one of them).
    mockGetDocs.mockResolvedValue([
      pastPayment(1, 200),
      pastPayment(1, 6800),
      pastPayment(2, 7000),
    ]);

    await recomputeBudgetRecommendation('rem');

    expect(mockGetDocs).toHaveBeenCalledWith(
      'users/test-uid/expenses',
      expect.objectContaining({
        where: [
          ['recurringGroupId', '==', 'g1'],
          ['paid', '==', true],
        ],
      }),
    );
    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/rem',
      expect.objectContaining({
        budgetRecommendation: expect.objectContaining({
          status: 'pending',
          suggestedBudgetedAmount: 7000,
        }),
      }),
    );
  });

  it('ignores trashed payments and the current month', async () => {
    useRecurringExpensesStore.setState({ items: [remainder as never] });
    mockGetDocs.mockResolvedValue([
      pastPayment(1, 5000),
      { ...pastPayment(2, 9000), lifecycleState: 'trashed' },
      pastPayment(0, 100),
    ]);

    await recomputeBudgetRecommendation('rem');

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/rem',
      expect.objectContaining({
        budgetRecommendation: expect.objectContaining({ status: 'none' }),
      }),
    );
  });

  it('does nothing for a remainder with no group or no statement total', async () => {
    useRecurringExpensesStore.setState({
      items: [
        { ...remainder, recurringGroupId: null, id: 'a' } as never,
        { ...remainder, statementTotal: null, id: 'b' } as never,
      ],
    });

    await recomputeBudgetRecommendation('a');
    await recomputeBudgetRecommendation('b');

    expect(mockGetDocs).not.toHaveBeenCalled();
    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });

  const pending = {
    ...EMPTY_BUDGET_RECOMMENDATION,
    rollingAverageAmount: 7000,
    suggestedBudgetedAmount: 7000,
    status: 'pending' as const,
  };

  it('accepting writes the statement total and leaves the derived amount alone', async () => {
    useRecurringExpensesStore.setState({
      items: [{ ...remainder, budgetRecommendation: pending } as never],
    });

    await acceptBudgetRecommendation('rem');

    const patch = mockUpdateDoc.mock.calls[0][1];
    expect(patch.statementTotal).toBe(7000);
    expect(patch).not.toHaveProperty('amount');
    expect(patch.budgetRecommendation.status).toBe('accepted');
  });

  it('undoing an accept restores the statement total', async () => {
    const snapshot = { amount: 5000, budgetRecommendation: pending };
    useRecurringExpensesStore.setState({
      items: [
        {
          ...remainder,
          statementTotal: 7000,
          budgetRecommendation: { ...pending, status: 'accepted' },
        } as never,
      ],
    });

    const reverted = await revertBudgetRecommendation('rem', snapshot, 'accepted');

    expect(reverted).toBe(true);
    const patch = mockUpdateDoc.mock.calls[0][1];
    expect(patch.statementTotal).toBe(5000);
    expect(patch).not.toHaveProperty('amount');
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
  it("rounds a new definition's typed amount to two decimals", async () => {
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

describe('Gastos rules fields', () => {
  const base = {
    name: 'Tarjeta',
    categoryId: 'c1',
    currency: 'GTQ',
    exchangeRateToDefault: 1,
    dueDay: 25,
    startDate: new Date(2026, 9, 1),
  };

  it('stores a fixed amount and an end as stored Timestamps', async () => {
    await addRecurringExpense({
      ...base,
      amount: 311,
      fixedAmount: true,
      recurrenceEnd: { type: 'count', count: 8, from: new Date(2026, 9, 1) },
    });

    const [, doc] = mockAddDoc.mock.calls[0];
    expect(doc).toMatchObject({
      amount: 311,
      fixedAmount: true,
      isStatementRemainder: false,
      statementTotal: null,
      recurrenceEnd: { type: 'count', count: 8 },
    });
  });

  it('writes explicit defaults, never undefined, for an expense with no rules', async () => {
    await addRecurringExpense({ ...base, amount: 50 });

    const [, doc] = mockAddDoc.mock.calls[0];
    expect(doc).toMatchObject({
      fixedAmount: false,
      isStatementRemainder: false,
      statementTotal: null,
      recurrenceEnd: null,
    });
  });

  it("stores a remainder's typed value as the statement total and its amount as 0", async () => {
    await addRecurringExpense({
      ...base,
      amount: 1000.004,
      recurringGroupId: 'g1',
      isStatementRemainder: true,
      fixedAmount: true,
    });

    const [, doc] = mockAddDoc.mock.calls[0];
    expect(doc).toMatchObject({
      amount: 0,
      statementTotal: 1000,
      isStatementRemainder: true,
      // The remainder has no amount to confirm, so it can't be fixed.
      fixedAmount: false,
    });
  });

  it('turns an edited expense into a remainder: typed value becomes the statement total', async () => {
    useRecurringExpensesStore.setState({
      items: [
        {
          id: 'r1',
          currency: 'GTQ',
          exchangeRateToDefault: 1,
          recurringGroupId: 'g1',
          lifecycleState: 'active',
          amount: 50,
          budgetRecommendation: EMPTY_BUDGET_RECOMMENDATION,
        } as never,
      ],
    });

    await updateRecurringExpense('r1', { amount: 7000, isStatementRemainder: true });

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/r1',
      expect.objectContaining({
        amount: 0,
        statementTotal: 7000,
        isStatementRemainder: true,
        fixedAmount: false,
      }),
    );
    // A derived amount is not a budget to compare an average against.
    expect(mockGetDocs).not.toHaveBeenCalled();
  });

  it('clears the statement total when an expense stops being the remainder', async () => {
    useRecurringExpensesStore.setState({
      items: [
        {
          id: 'r1',
          currency: 'GTQ',
          exchangeRateToDefault: 1,
          recurringGroupId: 'g1',
          lifecycleState: 'active',
          amount: 0,
          isStatementRemainder: true,
          statementTotal: 7000,
          budgetRecommendation: EMPTY_BUDGET_RECOMMENDATION,
        } as never,
      ],
    });
    mockGetDocs.mockResolvedValue([]);

    await updateRecurringExpense('r1', { amount: 400, isStatementRemainder: false });

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/r1',
      expect.objectContaining({ amount: 400, statementTotal: null, isStatementRemainder: false }),
    );
  });

  it('stops being the remainder when moved to no group, keeping the amount it stood for', async () => {
    useRecurringExpensesStore.setState({
      items: [
        {
          id: 'netflix',
          currency: 'GTQ',
          exchangeRateToDefault: 1,
          recurringGroupId: 'g1',
          lifecycleState: 'active',
          amount: 200,
          budgetRecommendation: EMPTY_BUDGET_RECOMMENDATION,
        } as never,
        {
          id: 'rest',
          currency: 'GTQ',
          exchangeRateToDefault: 1,
          recurringGroupId: 'g1',
          lifecycleState: 'active',
          amount: 0,
          isStatementRemainder: true,
          statementTotal: 1000,
          budgetRecommendation: EMPTY_BUDGET_RECOMMENDATION,
        } as never,
      ],
    });
    mockGetDocs.mockResolvedValue([]);

    await updateRecurringExpense('rest', { recurringGroupId: null });

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/rest',
      expect.objectContaining({
        recurringGroupId: null,
        isStatementRemainder: false,
        statementTotal: null,
        // 1,000 statement − Netflix 200, as it was derived before leaving.
        amount: 800,
      }),
    );
  });

  it('stops being the remainder when moved to a group that already has one', async () => {
    useRecurringExpensesStore.setState({
      items: [
        {
          id: 'rest-a',
          currency: 'GTQ',
          exchangeRateToDefault: 1,
          recurringGroupId: 'g2',
          lifecycleState: 'active',
          amount: 0,
          isStatementRemainder: true,
          statementTotal: 500,
          budgetRecommendation: EMPTY_BUDGET_RECOMMENDATION,
        } as never,
        {
          id: 'rest-b',
          currency: 'GTQ',
          exchangeRateToDefault: 1,
          recurringGroupId: 'g1',
          lifecycleState: 'active',
          amount: 0,
          isStatementRemainder: true,
          statementTotal: 1000,
          budgetRecommendation: EMPTY_BUDGET_RECOMMENDATION,
        } as never,
      ],
    });
    mockGetDocs.mockResolvedValue([]);

    await updateRecurringExpense('rest-b', { recurringGroupId: 'g2' });

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/recurringExpenses/rest-b',
      expect.objectContaining({ isStatementRemainder: false, statementTotal: null }),
    );
  });
});
