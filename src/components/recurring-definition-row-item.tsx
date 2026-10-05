import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BudgetRecommendationBadge } from '@/components/budget-recommendation-badge';
import { CategoryLabel } from '@/components/category-icon';
import { ThemedText } from '@/components/themed-text';
import { OverflowMenu, type OverflowMenuItem } from '@/components/ui/overflow-menu';
import { Spacing } from '@/constants/theme';
import type { WithId } from '@/lib/firebase/firestore.types';
import { formatCurrency } from '@/lib/format-currency';
import { formatMonthYear } from '@/lib/format-date';
import { summarizeRecurrenceEnd } from '@/lib/recurring-expense-rules';
import { isStatementRemainder, resolveDefinitionAmount } from '@/lib/statement-remainder';
import type { Category, RecurringExpense } from '@/types/firestore';

// A recurring expense *definition* has no amountInDefaultCurrency field of
// its own (unlike a generated instance/PaymentRow) — it's computed here so
// the definition structurally satisfies GroupableItem for the shared group
// core (src/lib/recurring-groups.ts).
//
// `amount` is the amount the definition stands for: its own, or — for a
// group's statement remainder — the one derived from the group's other
// members (src/lib/statement-remainder.ts). Hence the other definitions.
export type GroupableRecurringExpense = WithId<RecurringExpense> & {
  amountInDefaultCurrency: number;
};

export function toGroupableRecurringExpense(
  definition: WithId<RecurringExpense>,
  allDefinitions: readonly WithId<RecurringExpense>[],
  defaultCurrency: string,
): GroupableRecurringExpense {
  const resolved = resolveDefinitionAmount(definition, allDefinitions, defaultCurrency);
  return { ...definition, ...resolved };
}

type RecurringDefinitionRowItemProps = {
  definition: GroupableRecurringExpense;
  category: WithId<Category> | undefined;
  defaultCurrency: string;
  onEdit: () => void;
  overflowItems: OverflowMenuItem[];
};

// The "Recurrentes" section's row (gastos-v1 prototype): name, "Vence el día
// D · fixed/variable/statement remainder", category and how it ends, and the
// amount with its default-currency equivalent below when it's in another
// currency. Tapping the row opens the edit form; the ⋮ menu has the rest.
export function RecurringDefinitionRowItem({
  definition,
  category,
  defaultCurrency,
  onEdit,
  overflowItems,
}: RecurringDefinitionRowItemProps) {
  const { t, i18n } = useTranslation();

  const isRemainder = isStatementRemainder(definition);
  const isFixed = !isRemainder && (definition.fixedAmount ?? false);
  // A fixed amount is exact; a variable one is a budget, and the remainder is
  // worked out from its group — both are estimates.
  const isEstimate = !isFixed;
  const kindLabel = isRemainder
    ? t('expenses.row.remainder')
    : t(isFixed ? 'expenses.row.fixed' : 'expenses.row.variable');
  const end = summarizeRecurrenceEnd(definition, new Date());
  const endText = !end
    ? null
    : end.type === 'lastMonth'
      ? t('expenses.row.endsIn', { month: formatMonthYear(end.month, i18n.language) })
      : end.count <= 1
        ? t('expenses.row.lastPayment')
        : t('expenses.row.paymentsLeft', { count: end.count });

  return (
    <View>
      <View style={styles.row}>
        <Pressable
          onPress={onEdit}
          accessibilityRole="button"
          accessibilityLabel={`${t('common.edit')} ${definition.name}`}
          style={styles.body}
        >
          {/* Name and amount on the first row, pinned to the top so they line
              up; the lines under them span the full width. */}
          <View style={styles.topLine}>
            <ThemedText type="smallBold" style={styles.nameText}>
              {definition.name}
            </ThemedText>
            <View style={styles.amount}>
              <ThemedText type="smallBold" themeColor="danger">
                {`${isEstimate ? '≈ ' : ''}${formatCurrency(definition.amount, definition.currency)}`}
              </ThemedText>
              {definition.currency !== defaultCurrency && (
                <ThemedText type="caption" themeColor="textSecondary">
                  {`≈ ${formatCurrency(definition.amountInDefaultCurrency, defaultCurrency)}`}
                </ThemedText>
              )}
            </View>
          </View>
          <ThemedText type="caption" themeColor="textSecondary">
            {`${t('expenses.row.dueOn', { day: definition.dueDay })} · ${kindLabel}`}
          </ThemedText>
          <View style={styles.categoryLine}>
            <CategoryLabel category={category} />
            {endText && (
              <ThemedText type="caption" themeColor="textSecondary">
                {`· ${endText}`}
              </ThemedText>
            )}
          </View>
        </Pressable>
        <OverflowMenu
          accessibilityLabel={t('common.actionsFor', { name: definition.name })}
          items={overflowItems}
        />
      </View>
      <BudgetRecommendationBadge definition={definition} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.two,
    gap: Spacing.two,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.half,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  nameText: {
    flex: 1,
    minWidth: 0,
  },
  categoryLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  amount: {
    alignItems: 'flex-end',
    gap: Spacing.half,
  },
});
