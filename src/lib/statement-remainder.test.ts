import {
  findGroupRemainder,
  resolveDefinitionAmount,
  resolveRemainder,
  type RemainderDefinition,
} from './statement-remainder';

function definition(overrides: Partial<RemainderDefinition> & { id: string }): RemainderDefinition {
  return {
    amount: 0,
    currency: 'GTQ',
    exchangeRateToDefault: 1,
    recurringGroupId: 'card',
    lifecycleState: 'active',
    ...overrides,
  };
}

const netflix = definition({ id: 'netflix', amount: 150 });
const disney = definition({
  id: 'disney',
  amount: 6.45,
  currency: 'USD',
  exchangeRateToDefault: 7.75,
});
const remainder = definition({
  id: 'rest',
  isStatementRemainder: true,
  statementTotal: 1000,
});

describe('resolveRemainder', () => {
  it("is the statement total minus the group's other members, in the default currency", () => {
    // 150 + round(6.45 × 7.75 = 49.9875) = 150 + 49.99 = 199.99
    const result = resolveRemainder(remainder, [netflix, disney, remainder], 'GTQ');

    expect(result.amountInDefaultCurrency).toBe(800.01);
    expect(result.amount).toBe(800.01);
    expect(result.exceedsTotal).toBe(false);
  });

  it('follows the other members when one changes', () => {
    const pricier = { ...netflix, amount: 180 };

    expect(resolveRemainder(remainder, [pricier, remainder], 'GTQ').amount).toBe(820);
  });

  it('is never negative: 0 when the others already exceed the total', () => {
    const big = definition({ id: 'big', amount: 1200 });

    const result = resolveRemainder(remainder, [big, remainder], 'GTQ');

    expect(result.amount).toBe(0);
    expect(result.amountInDefaultCurrency).toBe(0);
    expect(result.exceedsTotal).toBe(true);
  });

  it('ignores members of other groups and archived or trashed ones', () => {
    const elsewhere = definition({ id: 'other', amount: 500, recurringGroupId: 'other-group' });
    const archived = definition({ id: 'old', amount: 500, lifecycleState: 'archived' });
    const trashed = definition({ id: 'gone', amount: 500, lifecycleState: 'trashed' });

    const result = resolveRemainder(remainder, [elsewhere, archived, trashed, remainder], 'GTQ');

    expect(result.amount).toBe(1000);
  });

  it('subtracts nothing when the remainder has no group', () => {
    const loose = { ...remainder, recurringGroupId: null };

    expect(resolveRemainder(loose, [netflix, loose], 'GTQ').amount).toBe(1000);
  });

  it('converts a statement total in another currency and gives the amount back in it', () => {
    const usdRemainder = definition({
      id: 'usd-rest',
      isStatementRemainder: true,
      statementTotal: 200,
      currency: 'USD',
      exchangeRateToDefault: 7.75,
    });

    // 200 USD = 1,550 GTQ; minus Netflix 150 = 1,400 GTQ = 180.65 USD (rounded).
    const result = resolveRemainder(usdRemainder, [netflix, usdRemainder], 'GTQ');

    expect(result.amountInDefaultCurrency).toBe(1400);
    expect(result.amount).toBe(180.65);
  });

  it('treats a missing statement total as 0', () => {
    const empty = { ...remainder, statementTotal: undefined };

    expect(resolveRemainder(empty, [empty], 'GTQ').amount).toBe(0);
  });
});

describe('resolveDefinitionAmount', () => {
  it("returns a regular definition's own amount and its default-currency equivalent", () => {
    expect(resolveDefinitionAmount(disney, [disney], 'GTQ')).toEqual({
      amount: 6.45,
      amountInDefaultCurrency: 49.99,
    });
  });

  it('derives the amount for the remainder', () => {
    expect(resolveDefinitionAmount(remainder, [netflix, remainder], 'GTQ').amount).toBe(850);
  });
});

describe('findGroupRemainder', () => {
  it("finds the group's remainder, skipping the one being edited", () => {
    expect(findGroupRemainder('card', [netflix, remainder])?.id).toBe('rest');
    expect(findGroupRemainder('card', [netflix, remainder], 'rest')).toBeUndefined();
  });

  it('ignores inactive definitions and other groups', () => {
    const archivedRest = { ...remainder, lifecycleState: 'archived' as const };

    expect(findGroupRemainder('card', [archivedRest])).toBeUndefined();
    expect(findGroupRemainder('other', [remainder])).toBeUndefined();
  });
});
