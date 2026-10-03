import { applyChangeToOpenInstance, useExpensesStore } from './expenses';
import { getDefaultCurrency } from './default-currency';
import { useRecurringExpensesStore } from './recurring-expenses';
import { openInstanceThisMonth } from '@/lib/expense-instances';
import { getExpenseAmount } from '@/lib/payments-dashboard';
import {
  isStatementRemainder,
  resolveRemainder,
  type RemainderDefinition,
} from '@/lib/statement-remainder';

// A statement remainder's open instance this month holds the amount derived
// when it was generated. When the group's other members change (and that
// change is applied to this month), the instance has to follow — otherwise
// the group's total would drift from the statement total the user typed.
//
// `overrides` are the just-written values of definitions the store may not
// reflect yet: the collection listener lags behind a local write, so a caller
// that just edited a definition passes its new state here instead of relying
// on a read.
export function syncOpenRemainderInstances(
  groupIds: readonly (string | null)[],
  now: Date,
  overrides: Readonly<Record<string, Partial<RemainderDefinition>>> = {},
): Promise<unknown> {
  const definitions: RemainderDefinition[] = useRecurringExpensesStore
    .getState()
    .items.map((item) => ({ ...item, ...overrides[item.id] }));
  const expenses = useExpensesStore.getState().items;
  const defaultCurrency = getDefaultCurrency();

  const affected = new Set(groupIds.filter((id): id is string => id !== null));
  const writes: Promise<unknown>[] = [];
  for (const remainder of definitions) {
    if (
      remainder.lifecycleState !== 'active' ||
      !isStatementRemainder(remainder) ||
      !remainder.recurringGroupId ||
      !affected.has(remainder.recurringGroupId)
    ) {
      continue;
    }
    const instance = openInstanceThisMonth(remainder.id, expenses, now);
    if (!instance) continue;

    const { amount } = resolveRemainder(remainder, definitions, defaultCurrency);
    if (getExpenseAmount(instance) !== amount) {
      writes.push(applyChangeToOpenInstance(instance.id, instance.date.toDate(), { amount }));
    }
  }
  return Promise.all(writes);
}
