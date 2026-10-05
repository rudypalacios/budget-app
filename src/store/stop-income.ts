import { archiveIncome, trashIncome } from './incomes';
import { restoreLifecycleRecord, unarchiveLifecycleRecord } from './lifecycle-actions';
import { archiveRecurringIncome, trashRecurringIncome } from './recurring-incomes';

export type StopOperation = 'archive' | 'trash';

// Writes aren't awaited — offline-first (FR-10): the local cache applies them
// at once and the server confirmation can take until reconnect. A write that
// is really rejected is reported through `onError`.
function fire(write: Promise<unknown>, onError: (error: unknown) => void) {
  write.catch(onError);
}

// Archives or trashes a recurring income definition — which stops it from
// generating more (FR-4e) and keeps every past record (FR-4d) — and, when
// asked, this month's still-open instance with it. Returns the undo that
// puts back exactly what this call changed.
export function stopRecurringIncome(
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
  const stopDefinition = operation === 'archive' ? archiveRecurringIncome : trashRecurringIncome;
  const stopInstance = operation === 'archive' ? archiveIncome : trashIncome;

  fire(stopDefinition(definitionId), onError);
  if (openInstanceId) fire(stopInstance(openInstanceId), onError);

  return () => {
    const bringBack = operation === 'archive' ? unarchiveLifecycleRecord : restoreLifecycleRecord;
    fire(bringBack('recurringIncome', definitionId, uid), onError);
    if (openInstanceId) fire(bringBack('income', openInstanceId, uid), onError);
  };
}

// Same for a one-time income. Returns its undo.
export function stopOneTimeIncome(
  { id, operation, uid }: { id: string; operation: StopOperation; uid: string },
  onError: (error: unknown) => void,
): () => void {
  fire(operation === 'archive' ? archiveIncome(id) : trashIncome(id), onError);

  return () => {
    const bringBack = operation === 'archive' ? unarchiveLifecycleRecord : restoreLifecycleRecord;
    fire(bringBack('income', id, uid), onError);
  };
}
