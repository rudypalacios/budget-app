/* eslint-disable import/first */
const mockArchiveExpense = jest.fn();
const mockTrashExpense = jest.fn();
const mockArchiveRecurring = jest.fn();
const mockTrashRecurring = jest.fn();
const mockUnarchive = jest.fn();
const mockRestore = jest.fn();

jest.mock('./expenses', () => ({
  archiveExpense: (...args: unknown[]) => mockArchiveExpense(...args),
  trashExpense: (...args: unknown[]) => mockTrashExpense(...args),
}));
jest.mock('./recurring-expenses', () => ({
  archiveRecurringExpense: (...args: unknown[]) => mockArchiveRecurring(...args),
  trashRecurringExpense: (...args: unknown[]) => mockTrashRecurring(...args),
}));
jest.mock('./lifecycle-actions', () => ({
  unarchiveLifecycleRecord: (...args: unknown[]) => mockUnarchive(...args),
  restoreLifecycleRecord: (...args: unknown[]) => mockRestore(...args),
}));

import { stopOneTimeExpense, stopRecurringExpense } from './stop-expense';
/* eslint-enable import/first */

const onError = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  [
    mockArchiveExpense,
    mockTrashExpense,
    mockArchiveRecurring,
    mockTrashRecurring,
    mockUnarchive,
    mockRestore,
  ].forEach((mock) => mock.mockResolvedValue(undefined));
});

describe('stopRecurringExpense', () => {
  it('archives the definition and, when asked, this month\'s instance too', () => {
    stopRecurringExpense(
      { definitionId: 'def', operation: 'archive', openInstanceId: 'inst', uid: 'u' },
      onError,
    );

    expect(mockArchiveRecurring).toHaveBeenCalledWith('def');
    expect(mockArchiveExpense).toHaveBeenCalledWith('inst');
  });

  it('keeps this month\'s instance when none is passed', () => {
    stopRecurringExpense(
      { definitionId: 'def', operation: 'trash', openInstanceId: null, uid: 'u' },
      onError,
    );

    expect(mockTrashRecurring).toHaveBeenCalledWith('def');
    expect(mockTrashExpense).not.toHaveBeenCalled();
  });

  it('returns an undo that brings back exactly what it changed', () => {
    const undo = stopRecurringExpense(
      { definitionId: 'def', operation: 'archive', openInstanceId: 'inst', uid: 'u' },
      onError,
    );

    undo();

    expect(mockUnarchive).toHaveBeenCalledWith('recurringExpense', 'def', 'u');
    expect(mockUnarchive).toHaveBeenCalledWith('expense', 'inst', 'u');
    expect(mockRestore).not.toHaveBeenCalled();
  });

  it('restores from trash on undo after a delete', () => {
    const undo = stopRecurringExpense(
      { definitionId: 'def', operation: 'trash', openInstanceId: null, uid: 'u' },
      onError,
    );

    undo();

    expect(mockRestore).toHaveBeenCalledWith('recurringExpense', 'def', 'u');
    expect(mockUnarchive).not.toHaveBeenCalled();
  });

  it('reports a rejected write instead of throwing', async () => {
    const failure = new Error('denied');
    mockArchiveRecurring.mockRejectedValue(failure);

    stopRecurringExpense(
      { definitionId: 'def', operation: 'archive', openInstanceId: null, uid: 'u' },
      onError,
    );
    await Promise.resolve();

    expect(onError).toHaveBeenCalledWith(failure);
  });
});

describe('stopOneTimeExpense', () => {
  it('archives a one-time expense and undoes it', () => {
    const undo = stopOneTimeExpense({ id: 'e1', operation: 'archive', uid: 'u' }, onError);

    expect(mockArchiveExpense).toHaveBeenCalledWith('e1');
    undo();
    expect(mockUnarchive).toHaveBeenCalledWith('expense', 'e1', 'u');
  });

  it('trashes a one-time expense and restores it on undo', () => {
    const undo = stopOneTimeExpense({ id: 'e1', operation: 'trash', uid: 'u' }, onError);

    expect(mockTrashExpense).toHaveBeenCalledWith('e1');
    undo();
    expect(mockRestore).toHaveBeenCalledWith('expense', 'e1', 'u');
  });
});
