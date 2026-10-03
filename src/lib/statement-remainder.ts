import { roundMoney } from '@/lib/money';
import type { RecurringExpense } from '@/types/firestore';

// The "statement remainder" expense (Gastos redesign): a group whose
// statement charges, say, Q 7,000 holds some expenses the user tracks on
// their own (subscriptions, Q 200) and one that is simply "everything else".
// The user types the statement total once; this expense's amount is derived
// — total minus the group's other members — so it follows them when they
// change.
//
// Everything is worked out in the default currency, where the members add up,
// and rounded once per figure like every stored money value (src/lib/money.ts).

export type RemainderDefinition = Pick<
  RecurringExpense,
  'amount' | 'currency' | 'exchangeRateToDefault' | 'recurringGroupId' | 'lifecycleState'
> & {
  id: string;
  isStatementRemainder?: boolean;
  statementTotal?: number | null;
};

export type ResolvedRemainder = {
  // In the remainder's own currency, like any definition's amount.
  amount: number;
  amountInDefaultCurrency: number;
  // The other members add up to more than the statement total, so there is
  // nothing left. The amount is then 0, never negative.
  exceedsTotal: boolean;
};

export function isStatementRemainder(definition: { isStatementRemainder?: boolean }): boolean {
  return definition.isStatementRemainder === true;
}

// What a definition adds to its group in the default currency. For the
// remainder this is the part the others leave, so it must be resolved with
// resolveRemainder, never read from `amount` (stored as 0).
function amountInDefault(definition: RemainderDefinition, defaultCurrency: string): number {
  return roundMoney(definition.amount * definition.exchangeRateToDefault, defaultCurrency);
}

export function resolveRemainder(
  remainder: RemainderDefinition,
  allDefinitions: readonly RemainderDefinition[],
  defaultCurrency: string,
): ResolvedRemainder {
  const totalInDefault = roundMoney(
    (remainder.statementTotal ?? 0) * remainder.exchangeRateToDefault,
    defaultCurrency,
  );

  // Only the group's live members count: an archived or trashed definition no
  // longer produces payments. With no group there is nobody to subtract.
  const others = remainder.recurringGroupId
    ? allDefinitions.filter(
        (definition) =>
          definition.id !== remainder.id &&
          definition.lifecycleState === 'active' &&
          definition.recurringGroupId === remainder.recurringGroupId &&
          !isStatementRemainder(definition),
      )
    : [];
  const othersInDefault = others.reduce(
    (sum, definition) => sum + amountInDefault(definition, defaultCurrency),
    0,
  );

  const leftInDefault = roundMoney(totalInDefault - othersInDefault, defaultCurrency);
  const amountInDefaultCurrency = Math.max(0, leftInDefault);
  return {
    amount: roundMoney(
      amountInDefaultCurrency / remainder.exchangeRateToDefault,
      remainder.currency,
    ),
    amountInDefaultCurrency,
    exceedsTotal: leftInDefault < 0,
  };
}

// The amount a definition really stands for: its own, or — for the
// remainder — the derived one. The single place callers should read it from.
export function resolveDefinitionAmount<T extends RemainderDefinition>(
  definition: T,
  allDefinitions: readonly RemainderDefinition[],
  defaultCurrency: string,
): { amount: number; amountInDefaultCurrency: number } {
  if (isStatementRemainder(definition)) {
    return resolveRemainder(definition, allDefinitions, defaultCurrency);
  }
  return {
    amount: definition.amount,
    amountInDefaultCurrency: amountInDefault(definition, defaultCurrency),
  };
}

// The remainder already in a group, if any — a group may have only one.
export function findGroupRemainder<T extends RemainderDefinition>(
  groupId: string,
  allDefinitions: readonly T[],
  exceptId?: string,
): T | undefined {
  return allDefinitions.find(
    (definition) =>
      definition.id !== exceptId &&
      definition.lifecycleState === 'active' &&
      definition.recurringGroupId === groupId &&
      isStatementRemainder(definition),
  );
}
