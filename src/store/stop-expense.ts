import { archiveExpense, trashExpense } from './expenses';
import { restoreLifecycleRecord, unarchiveLifecycleRecord } from './lifecycle-actions';
import { archiveRecurringExpense, trashRecurringExpense } from './recurring-expenses';

export type StopOperation = 'archive' | 'trash';

// Writes aren't awaited — offline-first (FR-10): the local cache applies them
// at once and the server confirmation can take until reconnect. A write that
// is really rejected is reported through `onError`.
function fire(write: Promise<unknown>, onError: (error: unknown) => void) {
  write.catch(onError);
}

// Archives or trashes a recurring expense definition — which stops it from
// generating more (FR-4e) and keeps every past record (FR-4d) — and, when
// asked, this month's still-open instance with it. Returns the undo that
// puts back exactly what this call changed.
export function stopRecurringExpense(
  {
    definitionId,
    operation,
    openInstanceId,
    uid,
  }: {
    definitionId: string;
    operation: StopOperation;
    // Pass the open instance's id only when it should be removed too.
    openInstanceId: string | null;
    uid: string;
  },
  onError: (error: unknown) => void,
): () => void {
  const stopDefinition = operation === 'archive' ? archiveRecurringExpense : trashRecurringExpense;
  const stopInstance = operation === 'archive' ? archiveExpense : trashExpense;

  fire(stopDefinition(definitionId), onError);
  if (openInstanceId) fire(stopInstance(openInstanceId), onError);

  return () => {
    const bringBack = operation === 'archive' ? unarchiveLifecycleRecord : restoreLifecycleRecord;
    fire(bringBack('recurringExpense', definitionId, uid), onError);
    if (openInstanceId) fire(bringBack('expense', openInstanceId, uid), onError);
  };
}

// Same for a one-time expense. Returns its undo.
export function stopOneTimeExpense(
  { id, operation, uid }: { id: string; operation: StopOperation; uid: string },
  onError: (error: unknown) => void,
): () => void {
  fire(operation === 'archive' ? archiveExpense(id) : trashExpense(id), onError);

  return () => {
    const bringBack = operation === 'archive' ? unarchiveLifecycleRecord : restoreLifecycleRecord;
    fire(bringBack('expense', id, uid), onError);
  };
}
