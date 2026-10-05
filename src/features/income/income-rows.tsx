import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { CategoryLabel } from '@/components/category-icon';
import { ThemedText } from '@/components/themed-text';
import { OverflowMenu, type OverflowMenuItem } from '@/components/ui/overflow-menu';
import { Switch } from '@/components/ui/switch';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import type { WithId } from '@/lib/firebase/firestore.types';
import { formatCurrency, formatSignedCurrency } from '@/lib/format-currency';
import { formatMonthYear, formatShortDate } from '@/lib/format-date';
import { paymentWeekday } from '@/lib/income-list';
import { paymentsLeft, recurrenceEndFromStored } from '@/lib/recurrence-end';
import type { Category, OneTimeIncome, RecurringIncome } from '@/types/firestore';

type IncomeAmountProps = {
  amount: number;
  currency: string;
  amountInDefaultCurrency: number;
  defaultCurrency: string;
  // "≈" before an amount that is only expected, e.g. a variable one.
  approximate?: boolean;
};

// Income in green with a "+"; in a foreign currency, its own amount on top
// and the default-currency equivalent below (ingresos-v1 prototype).
function IncomeAmount({
  amount,
  currency,
  amountInDefaultCurrency,
  defaultCurrency,
  approximate = false,
}: IncomeAmountProps) {
  return (
    <View style={styles.amount}>
      <ThemedText type="smallBold" themeColor="success">
        {`${approximate ? '≈ ' : ''}${formatSignedCurrency(amount, currency, { showPlus: true })}`}
      </ThemedText>
      {currency !== defaultCurrency && (
        <ThemedText type="caption" themeColor="textSecondary">
          {`≈ ${formatCurrency(amountInDefaultCurrency, defaultCurrency)}`}
        </ThemedText>
      )}
    </View>
  );
}

// "3 payments left" / "Last payment" / "Ends in November 2026", or nothing
// when the income never ends.
function describeEnd(
  definition: WithId<RecurringIncome>,
  t: (key: string, options?: Record<string, unknown>) => string,
  language: string,
): string | null {
  const end = recurrenceEndFromStored(definition.recurrenceEnd);
  if (!end) return null;
  if (end.type === 'lastMonth') {
    return t('income.row.endsIn', { month: formatMonthYear(end.lastMonth, language) });
  }
  const left = paymentsLeft(
    {
      frequency: definition.frequency,
      startDate: definition.startDate.toDate(),
      dayOfMonth: definition.dayOfMonth,
      anchorDate: definition.anchorDate ? definition.anchorDate.toDate() : null,
    },
    end,
    new Date(),
  );
  return left <= 1 ? t('income.row.lastPayment') : t('income.row.paymentsLeft', { count: left });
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
  const { t, i18n } = useTranslation();
  const weekday = t(`income.weekdays.${paymentWeekday(definition)}`);
  // Definitions from before the redesign have no fixedAmount: not fixed.
  const isFixed = definition.fixedAmount ?? false;
  const endText = describeEnd(definition, t, i18n.language);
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
        {/* Name and amount on the first row, pinned to the top so they line
            up; the lines under them span the full width. */}
        <View style={styles.topLine}>
          <ThemedText type="smallBold" style={styles.nameText}>
            {definition.name}
          </ThemedText>
          <IncomeAmount
            amount={definition.amount}
            currency={definition.currency}
            amountInDefaultCurrency={definition.amount * definition.exchangeRateToDefault}
            defaultCurrency={defaultCurrency}
            approximate={!isFixed}
          />
        </View>
        <ThemedText type="caption" themeColor="textSecondary">
          {`${frequencyText} · ${t(isFixed ? 'income.row.fixed' : 'income.row.variable')}`}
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
        <View style={styles.topLine}>
          <ThemedText type="smallBold" style={styles.nameText}>
            {income.name}
          </ThemedText>
          <IncomeAmount
            amount={income.amount}
            currency={income.currency}
            amountInDefaultCurrency={income.amountInDefaultCurrency}
            defaultCurrency={defaultCurrency}
          />
        </View>
        <View style={styles.bottomLine}>
          <View style={styles.details}>
            <ThemedText type="caption" themeColor="textSecondary">
              {`${t('payments.status.expected')} · ${formatShortDate(income.date.toDate())}`}
            </ThemedText>
            <CategoryLabel category={category} />
          </View>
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
    minWidth: 0,
    gap: Spacing.half,
    minHeight: MinTouchTarget,
    paddingVertical: Spacing.two,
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
  // One-time income: the expected date and category on the left, the
  // "received" switch on the right.
  bottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  details: {
    flex: 1,
    gap: Spacing.half,
  },
  categoryLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  amount: {
    alignItems: 'flex-end',
  },
});
