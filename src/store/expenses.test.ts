// Mocks first — same idiom as currencies.test.ts/user-settings.test.ts.
/* eslint-disable import/first */
const mockUpdateDoc = jest.fn();
const mockDeleteDoc = jest.fn();
const mockAddDoc = jest.fn();
const mockGetDocs = jest.fn();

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
// now imports recomputeBudgetRecommendation (via recurring-expenses.ts),
// which reads useSessionStore.
jest.mock('@/store/session', () => ({
  useSessionStore: { getState: () => ({ uid: 'test-uid' }) },
}));

import {
  addExpense,
  applyChangeToOpenInstance,
  archiveExpense,
  purgeExpense,
  restoreExpense,
  setExpenseGroupId,
  setExpensePaid,
  settleExpense,
  subscribeExpenses,
  trashExpense,
  updateExpense,
  useExpensesStore,
} from './expenses';
import { subscribeRecurringExpenses, useRecurringExpensesStore } from './recurring-expenses';
/* eslint-enable import/first */

beforeAll(() => {
  subscribeExpenses('test-uid');
  // recomputeBudgetRecommendation writes through the recurringExpenses store.
  subscribeRecurringExpenses('test-uid');
});

beforeEach(() => {
  mockUpdateDoc.mockClear();
  mockDeleteDoc.mockClear();
  mockAddDoc.mockClear();
  mockTrashRetentionDays = 30;
  useExpensesStore.setState({
    items: [],
    isLoading: false,
    error: null,
    fromCache: false,
    hasPendingWrites: false,
  });
});

describe('archiveExpense', () => {
  it('sets lifecycleState to archived and clears trash fields', async () => {
    await archiveExpense('e1');

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/expenses/e1',
      expect.objectContaining({
        lifecycleState: 'archived',
        trashedFromState: null,
        trashedAt: null,
        purgeAt: null,
      }),
    );
  });
});

describe('trashExpense', () => {
  it("captures the record's current lifecycleState as trashedFromState and reads trashRetentionDays from settings", async () => {
    useExpensesStore.setState({ items: [{ id: 'e1', lifecycleState: 'active' } as never] });
    mockTrashRetentionDays = 45;

    await trashExpense('e1');

    const [path, patch] = mockUpdateDoc.mock.calls[0];
    expect(path).toBe('users/test-uid/expenses/e1');
    expect(patch).toMatchObject({ lifecycleState: 'trashed', trashedFromState: 'active' });
    // toTimestamp() is a type-only cast (src/lib/timestamp.ts) — at runtime
    // these are still plain Date objects, not real Timestamp instances.
    const trashedAt = patch.trashedAt as unknown as Date;
    const purgeAt = patch.purgeAt as unknown as Date;
    expect(purgeAt).toEqual(new Date(trashedAt.getTime() + 45 * 24 * 60 * 60 * 1000));
  });

  it('throws for an id that is not in the store', () => {
    expect(() => trashExpense('missing')).toThrow();
    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });
});

describe('restoreExpense', () => {
  it('restores to trashedFromState and clears trash fields', async () => {
    useExpensesStore.setState({
      items: [
        {
          id: 'e1',
          lifecycleState: 'trashed',
          trashedFromState: 'archived',
          archivedAt: null,
        } as never,
      ],
    });

    await restoreExpense('e1');

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/expenses/e1',
      expect.objectContaining({
        lifecycleState: 'archived',
        trashedFromState: null,
        trashedAt: null,
        purgeAt: null,
      }),
    );
  });

  it('throws when the record is not currently trashed', () => {
    useExpensesStore.setState({
      items: [{ id: 'e1', lifecycleState: 'active', trashedFromState: null } as never],
    });

    expect(() => restoreExpense('e1')).toThrow();
    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });
});

describe('purgeExpense', () => {
  it('deletes the doc', async () => {
    await purgeExpense('e1');

    expect(mockDeleteDoc).toHaveBeenCalledWith('users/test-uid/expenses/e1');
  });
});

describe('setExpenseGroupId', () => {
  it('writes the given recurringGroupId', async () => {
    await setExpenseGroupId('e1', 'g1');

    expect(mockUpdateDoc).toHaveBeenCalledWith('users/test-uid/expenses/e1', {
      recurringGroupId: 'g1',
    });
  });

  it('clears the group when passed null', async () => {
    await setExpenseGroupId('e1', null);

    expect(mockUpdateDoc).toHaveBeenCalledWith('users/test-uid/expenses/e1', {
      recurringGroupId: null,
    });
  });
});

describe('money rounding on save', () => {
  it('rounds a typed amount to two decimals and converts with the full rate', () => {
    addExpense({
      name: 'Orange Host',
      categoryId: 'c1',
      amount: 13.8849,
      currency: 'USD',
      exchangeRateToDefault: 7.7712,
      rateSource: 'manual',
      date: new Date(2026, 8, 4),
    });

    const [, doc] = mockAddDoc.mock.calls[0];
    expect(doc.amount).toBe(13.88);
    // 13.88 × 7.7712 = 107.864… — rounded once, from the full rate.
    expect(doc.amountInDefaultCurrency).toBe(107.86);
  });

  it('rounds an edited amount and its default-currency equivalent', async () => {
    useExpensesStore.setState({
      items: [{ id: 'e1', currency: 'USD', exchangeRateToDefault: 7.7712 } as never],
    });

    await updateExpense('e1', { amount: 7.231567489 });

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/expenses/e1',
      expect.objectContaining({ amount: 7.23, amountInDefaultCurrency: 56.19 }),
    );
  });
});

describe('settleExpense', () => {
  it('writes the amount, currency, derived rate and equivalent together, and marks it paid', async () => {
    useExpensesStore.setState({
      items: [{ id: 'e1', currency: 'USD', exchangeRateToDefault: 7.77 } as never],
    });

    await settleExpense('e1', {
      amount: 13.88,
      currency: 'USD',
      exchangeRateToDefault: 108.5 / 13.88,
      amountInDefaultCurrency: 108.5,
    });

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/expenses/e1',
      expect.objectContaining({
        paid: true,
        amount: 13.88,
        currency: 'USD',
        exchangeRateToDefault: 108.5 / 13.88,
        amountInDefaultCurrency: 108.5,
        rateSource: 'manual',
      }),
    );
  });
});

describe('applyChangeToOpenInstance', () => {
  it("puts the new amount, converted with the instance's own rate, and the group on it", async () => {
    useExpensesStore.setState({
      items: [{ id: 'i1', exchangeRateToDefault: 7.75 } as never],
    });

    await applyChangeToOpenInstance('i1', new Date(2026, 9, 25), {
      amount: 6.45,
      recurringGroupId: 'g1',
    });

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/expenses/i1',
      expect.objectContaining({
        amount: 6.45,
        amountInDefaultCurrency: 49.99,
        recurringGroupId: 'g1',
      }),
    );
    // budgetedAmount/budgetedCurrency are locked by firestore.rules (FR-16).
    const [, patch] = mockUpdateDoc.mock.calls[0];
    expect(patch).not.toHaveProperty('budgetedAmount');
    expect(patch).not.toHaveProperty('date');
  });

  it('moves the date when the due day changed', async () => {
    useExpensesStore.setState({ items: [{ id: 'i1', exchangeRateToDefault: 1 } as never] });

    await applyChangeToOpenInstance('i1', new Date(2026, 9, 25), { dueDay: 5 });

    const [, patch] = mockUpdateDoc.mock.calls[0];
    // toTimestamp is a type-only cast: still a plain Date at runtime.
    expect(patch.date).toEqual(new Date(2026, 9, 5));
  });
});

describe('recomputing the statement remainder when a group payment changes', () => {
  it("re-evaluates the group's remainder when any member is paid", async () => {
    useRecurringExpensesStore.setState({
      items: [
        {
          id: 'rem',
          isStatementRemainder: true,
          statementTotal: 5000,
          amount: 0,
          currency: 'GTQ',
          exchangeRateToDefault: 1,
          recurringGroupId: 'g1',
          lifecycleState: 'active',
          budgetRecommendation: { status: 'none', dismissedAtAverageAmount: null },
        } as never,
      ],
    });
    useExpensesStore.setState({
      items: [{ id: 'e1', kind: 'oneTime', recurringGroupId: 'g1' } as never],
    });
    mockGetDocs.mockReset();
    mockGetDocs.mockResolvedValue([]);

    await setExpensePaid('e1', true);

    expect(mockGetDocs).toHaveBeenCalledWith(
      'users/test-uid/expenses',
      expect.objectContaining({
        where: [
          ['recurringGroupId', '==', 'g1'],
          ['paid', '==', true],
        ],
      }),
    );
  });

  it('does nothing extra for an expense outside any group', async () => {
    useRecurringExpensesStore.setState({ items: [] });
    useExpensesStore.setState({
      items: [{ id: 'e2', kind: 'oneTime', recurringGroupId: null } as never],
    });
    mockGetDocs.mockReset();

    await setExpensePaid('e2', true);

    expect(mockGetDocs).not.toHaveBeenCalled();
  });
});
