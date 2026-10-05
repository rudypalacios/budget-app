// Mocks first — same idiom as expenses.test.ts.
/* eslint-disable import/first */
const mockUpdateDoc = jest.fn();

jest.mock('@/lib/firebase/firestore', () => ({
  firestoreClient: {
    updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
    deleteDoc: jest.fn(),
    setDoc: jest.fn(),
    addDoc: jest.fn(),
    getDoc: jest.fn(),
    getDocs: jest.fn(),
    batchUpdate: jest.fn(),
    subscribeDoc: jest.fn(),
    subscribeCollection: jest.fn().mockReturnValue(() => {}),
  },
}));

jest.mock('@/store/user-settings', () => ({
  useUserSettingsStore: { getState: () => ({ data: { defaultCurrency: 'GTQ' } }) },
}));

jest.mock('@/store/session', () => ({
  useSessionStore: { getState: () => ({ uid: 'test-uid' }) },
}));

import { subscribeExpenses, useExpensesStore } from './expenses';
import { subscribeRecurringExpenses, useRecurringExpensesStore } from './recurring-expenses';
import { syncOpenRemainderInstances } from './statement-remainder-sync';
/* eslint-enable import/first */

const NOW = new Date(2026, 9, 3);

function ts(date: Date) {
  return { toDate: () => date };
}

function definition(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    amount: 0,
    currency: 'GTQ',
    exchangeRateToDefault: 1,
    recurringGroupId: 'card',
    lifecycleState: 'active',
    ...extra,
  } as never;
}

function instance(id: string, definitionId: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    kind: 'recurringInstance',
    recurringExpenseId: definitionId,
    date: ts(new Date(2026, 9, 25)),
    paid: false,
    skipped: false,
    lifecycleState: 'active',
    amount: null,
    budgetedAmount: 0,
    exchangeRateToDefault: 1,
    ...extra,
  } as never;
}

beforeAll(() => {
  subscribeExpenses('test-uid');
  subscribeRecurringExpenses('test-uid');
});

beforeEach(() => {
  mockUpdateDoc.mockReset().mockResolvedValue(undefined);
  useRecurringExpensesStore.setState({
    items: [
      definition('netflix', { amount: 150 }),
      definition('rest', { isStatementRemainder: true, statementTotal: 1000 }),
    ],
  });
  useExpensesStore.setState({ items: [instance('rest_2026-10', 'rest', { budgetedAmount: 850 })] });
});

describe('syncOpenRemainderInstances', () => {
  it('updates the open remainder instance when another member changed', async () => {
    await syncOpenRemainderInstances(['card'], NOW, { netflix: { amount: 180 } });

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/expenses/rest_2026-10',
      expect.objectContaining({ amount: 820, amountInDefaultCurrency: 820 }),
    );
  });

  it('leaves it alone when the amount is already right', async () => {
    useExpensesStore.setState({
      items: [instance('rest_2026-10', 'rest', { amount: 850, budgetedAmount: 850 })],
    });

    await syncOpenRemainderInstances(['card'], NOW);

    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });

  it('ignores groups that were not affected', async () => {
    await syncOpenRemainderInstances(['other'], NOW, { netflix: { amount: 180 } });

    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });

  it('never touches a paid instance', async () => {
    useExpensesStore.setState({ items: [instance('rest_2026-10', 'rest', { paid: true })] });

    await syncOpenRemainderInstances(['card'], NOW, { netflix: { amount: 180 } });

    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });

  it('follows a changed statement total on the remainder itself', async () => {
    await syncOpenRemainderInstances(['card'], NOW, { rest: { statementTotal: 1200 } });

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      'users/test-uid/expenses/rest_2026-10',
      expect.objectContaining({ amount: 1050 }),
    );
  });

  it('ignores null group ids', async () => {
    await syncOpenRemainderInstances([null], NOW);

    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });
});
