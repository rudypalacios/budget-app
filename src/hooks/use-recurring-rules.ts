import { useMemo } from 'react';

import {
  validateRecurringRules,
  type RecurringRulesError,
  type RecurringRulesValues,
} from '@/lib/recurring-expense-rules';
import { findGroupRemainder } from '@/lib/statement-remainder';
import { useRecurringExpensesStore } from '@/store/recurring-expenses';

// What the rules fields need to know that isn't in the form values: who is
// the chosen group's remainder already (so this expense can't be), and what
// is wrong with the rules as typed. `editingId` keeps an expense from
// counting against itself when it is edited.
export function useRecurringRules(
  rules: RecurringRulesValues,
  groupId: string | null,
  editingId?: string,
): { takenBy: string | null; error: RecurringRulesError | null } {
  const definitions = useRecurringExpensesStore((state) => state.items);

  return useMemo(() => {
    const taken = groupId ? findGroupRemainder(groupId, definitions, editingId) : undefined;
    const takenBy = taken?.name ?? null;
    return {
      takenBy,
      error: validateRecurringRules(rules, { groupId, takenBy, now: new Date() }),
    };
  }, [rules, groupId, editingId, definitions]);
}

// Whether a group can take this expense as its remainder — used to drop the
// flag when the user switches to a group that already has one.
export function groupHasOtherRemainder(groupId: string | null, editingId?: string): boolean {
  if (!groupId) return false;
  const definitions = useRecurringExpensesStore.getState().items;
  return !!findGroupRemainder(groupId, definitions, editingId);
}
