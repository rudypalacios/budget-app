import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { CategoryLabel } from '@/components/category-icon';
import { ThemedText } from '@/components/themed-text';
import { OverflowMenu, type OverflowMenuItem } from '@/components/ui/overflow-menu';
import { Switch } from '@/components/ui/switch';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import type { WithId } from '@/lib/firebase/firestore.types';
import { formatCurrency, formatSignedCurrency } from '@/lib/format-currency';
import { formatShortDate } from '@/lib/format-date';
import { paymentWeekday } from '@/lib/income-list';
import type { Category, OneTimeIncome, RecurringIncome } from '@/types/firestore';

type IncomeAmountProps = {
  amount: number;
  currency: string;
  amountInDefaultCurrency: number;
  defaultCurrency: string;
};

// Income in green with a "+"; in a foreign currency, its own amount on top
// and the default-currency equivalent below (ingresos-v1 prototype).
function IncomeAmount({
  amount,
  currency,
  amountInDefaultCurrency,
  defaultCurrency,
}: IncomeAmountProps) {
  return (
    <View style={styles.amount}>
      <ThemedText type="smallBold" themeColor="success">
        {formatSignedCurrency(amount, currency, { showPlus: true })}
      </ThemedText>
      {currency !== defaultCurrency && (
        <ThemedText type="caption" themeColor="textSecondary">
          {`≈ ${formatCurrency(amountInDefaultCurrency, defaultCurrency)}`}
        </ThemedText>
      )}
    </View>
  );
}

export type RecurringIncomeRowProps = {
  definition: WithId<RecurringIncome>;
  category: WithId<Category> | undefined;
  defaultCurrency: string;
  onEdit: () => void;
  menuItems: OverflowMenuItem[];
};

export function RecurringIncomeRow({
  definition,
  category,
  defaultCurrency,
  onEdit,
  menuItems,
}: RecurringIncomeRowProps) {
  const { t } = useTranslation();
  const weekday = t(`income.weekdays.${paymentWeekday(definition)}`);
  const frequencyText =
    definition.frequency === 'monthly'
      ? t('income.frequency.monthlyOn', { day: definition.dayOfMonth })
      : definition.frequency === 'weekly'
        ? t('income.frequency.weeklyOn', { weekday })
        : t('income.frequency.biweeklyOn', { weekday });

  return (
    <View style={styles.row}>
      <Pressable
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel={t('common.edit') + ' ' + definition.name}
        style={styles.body}
      >
        <View style={styles.main}>
          <ThemedText type="smallBold">{definition.name}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            {frequencyText}
          </ThemedText>
          <CategoryLabel category={category} />
        </View>
        <IncomeAmount
          amount={definition.amount}
          currency={definition.currency}
          amountInDefaultCurrency={definition.amount * definition.exchangeRateToDefault}
          defaultCurrency={defaultCurrency}
        />
      </Pressable>
      <OverflowMenu
        accessibilityLabel={t('common.actionsFor', { name: definition.name })}
        items={menuItems}
      />
    </View>
  );
}

export type OneTimeIncomeRowProps = {
  income: WithId<OneTimeIncome>;
  category: WithId<Category> | undefined;
  defaultCurrency: string;
  onEdit: () => void;
  onMarkReceived: () => void;
  menuItems: OverflowMenuItem[];
};

export function OneTimeIncomeRow({
  income,
  category,
  defaultCurrency,
  onEdit,
  onMarkReceived,
  menuItems,
}: OneTimeIncomeRowProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.row}>
      <Pressable
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel={t('common.edit') + ' ' + income.name}
        style={styles.body}
      >
        <View style={styles.main}>
          <ThemedText type="smallBold">{income.name}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            {`${t('payments.status.expected')} · ${formatShortDate(income.date.toDate())}`}
          </ThemedText>
          <CategoryLabel category={category} />
        </View>
        <View style={styles.aside}>
          <IncomeAmount
            amount={income.amount}
            currency={income.currency}
            amountInDefaultCurrency={income.amountInDefaultCurrency}
            defaultCurrency={defaultCurrency}
          />
          <Switch
            value={false}
            onValueChange={onMarkReceived}
            accessibilityLabel={t('payments.markAs', {
              name: income.name,
              state: t('payments.state.received'),
            })}
          />
        </View>
      </Pressable>
      <OverflowMenu
        accessibilityLabel={t('common.actionsFor', { name: income.name })}
        items={menuItems}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  // The whole text/amount area is the "edit" target, like the prototype's
  // row button; the ⋮ menu sits outside it.
  body: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: MinTouchTarget,
    paddingVertical: Spacing.two,
  },
  main: {
    flex: 1,
    gap: Spacing.half,
  },
  aside: {
    alignItems: 'flex-end',
    gap: Spacing.one,
  },
  amount: {
    alignItems: 'flex-end',
  },
});
