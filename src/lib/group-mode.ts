import type { PaymentRow } from '@/lib/payments-dashboard';

// Panel redesign (fase 4, panel-v4 §7, RN-PAN-D14) — the rules of the "Agrupar"
// mode, pure so they can be unit tested; the screen only holds the selection.

// Only a pending expense that is not in a group yet gets a checkbox: income is
// never grouped (RN-PAN-D2), a settled row has nothing left to group this
// month, a row already in a group moves with "Grupo…" instead, and the
// statement remainder's membership is changed where the recurring lives.
export function isSelectableForGrouping(row: PaymentRow, isRemainder: boolean): boolean {
  return (
    row.direction === 'expense' &&
    !row.paid &&
    !row.skipped &&
    row.recurringGroupId === null &&
    !isRemainder
  );
}

export const MIN_ROWS_TO_GROUP = 2;

export type GroupCreationError = 'tooFew' | 'noName';

// The first thing that stops "Crear grupo", in the order the bar reports it.
export function validateGroupCreation(
  selectedCount: number,
  name: string,
): GroupCreationError | null {
  if (selectedCount < MIN_ROWS_TO_GROUP) return 'tooFew';
  if (name.trim() === '') return 'noName';
  return null;
}
