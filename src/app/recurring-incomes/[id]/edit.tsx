import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ModalHeader } from '@/components/modal-header';
import {
  RecurringIncomeForm,
  type RecurringIncomeFormValues,
} from '@/components/recurring-income-form';
import { ScreenScroll } from '@/components/screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { parseAmountInput } from '@/lib/currency-input';
import {
  buildRecurrenceEnd,
  changesPayments,
  type RecurringIncomeFormInput,
} from '@/lib/income-form';
import { currentMonthState, openInstancesThisMonth } from '@/lib/income-list';
import {
  countStartFor,
  paymentsLeft,
  recurrenceEndFromStored,
  type RecurrenceEndDates,
} from '@/lib/recurrence-end';
import { toTimestamp } from '@/lib/timestamp';
import { goBack } from '@/lib/navigation';
import { getConfiguredRate } from '@/store/currencies';
import { applyDefinitionChangeToOpenInstances, useIncomesStore } from '@/store/incomes';
import { updateRecurringIncome, useRecurringIncomesStore } from '@/store/recurring-incomes';
import { showToast } from '@/store/toast';
import { useUserSettingsStore } from '@/store/user-settings';

export default function EditRecurringIncomeScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const items = useRecurringIncomesStore((state) => state.items);
  const incomes = useIncomesStore((state) => state.items);
  const definition = items.find((item) => item.id === id);
  const defaultCurrency = useUserSettingsStore((state) => state.data?.defaultCurrency ?? 'GTQ');

  if (!definition) {
    return (
      <ScreenScroll>
        <ModalHeader title={t('recurringIncome.notFoundTitle')} />
        <ThemedText>{t('recurringIncome.notFoundBody')}</ThemedText>
      </ScreenScroll>
    );
  }

  const now = new Date();
  const storedEnd = recurrenceEndFromStored(definition.recurrenceEnd);
  const startDate = definition.startDate.toDate();
  // Weekly/biweekly definitions from before the redesign have no anchor
  // stored; their schedule already falls back to the start date.
  const anchorDate = definition.anchorDate ? definition.anchorDate.toDate() : null;
  const schedule = {
    frequency: definition.frequency,
    startDate,
    dayOfMonth: definition.dayOfMonth,
    anchorDate,
  };
  const currentMonth = currentMonthState(id, incomes, now);
  const openInstances = openInstancesThisMonth(id, incomes, now);

  const initialValues: RecurringIncomeFormValues = {
    name: definition.name,
    categoryId: definition.categoryId,
    amount: String(definition.amount),
    currency: definition.currency,
    frequency: definition.frequency,
    dayOfMonth: definition.dayOfMonth ? String(definition.dayOfMonth) : '',
    anchorDate: definition.frequency === 'monthly' ? null : (anchorDate ?? startDate),
    fixed: definition.fixedAmount ?? false,
    endType: storedEnd?.type ?? 'never',
    // For a count, the form shows how many payments are left, not the total
    // it was created with.
    endCount: storedEnd?.type === 'count' ? String(paymentsLeft(schedule, storedEnd, now)) : '',
    endMonth: storedEnd?.type === 'lastMonth' ? storedEnd.lastMonth : null,
    start: 'thisMonth',
    applyToCurrentMonth: false,
  };

  // Where a newly typed count starts: this month's pending payments when
  // they take the change, otherwise next month.
  function countStartFrom(values: RecurringIncomeFormValues): Date {
    if (values.applyToCurrentMonth && openInstances.length > 0) {
      const earliest = Math.min(...openInstances.map((instance) => instance.date.toMillis()));
      return countStartFor(values.frequency, new Date(earliest));
    }
    return countStartFor(values.frequency, new Date(now.getFullYear(), now.getMonth() + 1, 1));
  }

  function resolveEnd(values: RecurringIncomeFormInput & { applyToCurrentMonth: boolean }) {
    // Leaving "payments left" as it was keeps the stored count, whose start
    // doesn't move just because something else was edited.
    const countUntouched =
      values.endType === 'count' &&
      storedEnd?.type === 'count' &&
      values.endCount === initialValues.endCount;
    if (countUntouched) return storedEnd as RecurrenceEndDates;
    return buildRecurrenceEnd(values, countStartFrom({ ...initialValues, ...values }));
  }

  function handleSubmit(values: RecurringIncomeFormValues) {
    const { exchangeRateToDefault } = getConfiguredRate(values.currency, defaultCurrency);
    const isMonthly = values.frequency === 'monthly';
    const amount = parseAmountInput(values.amount);
    const dayOfMonth = isMonthly ? Number(values.dayOfMonth) : null;
    const newAnchor = isMonthly ? null : values.anchorDate;

    const changed = changesPayments(
      {
        amount: definition!.amount,
        currency: definition!.currency,
        frequency: definition!.frequency,
        dayOfMonth: definition!.dayOfMonth,
        anchorTime: anchorDate ? anchorDate.getTime() : null,
      },
      {
        amount,
        currency: values.currency,
        frequency: values.frequency,
        dayOfMonth,
        anchorTime: newAnchor ? newAnchor.getTime() : null,
      },
    );

    const failed = (error: unknown) => {
      showToast(t('income.stop.failed'));
      console.warn('[recurring-income-edit] save failed:', error);
    };

    updateRecurringIncome(id, {
      name: values.name,
      categoryId: values.categoryId,
      amount,
      currency: values.currency,
      exchangeRateToDefault,
      frequency: values.frequency,
      dayOfMonth,
      anchorDate: newAnchor ? toTimestamp(newAnchor) : null,
      fixedAmount: values.fixed,
      recurrenceEnd: resolveEnd(values),
    }).catch(failed);

    const applyNow = values.applyToCurrentMonth && openInstances.length > 0;
    if (applyNow) {
      // A payment keeps the currency and rate it was written with, so an
      // amount in a different currency can't be copied onto it; the day only
      // applies when the frequency stayed the same.
      applyDefinitionChangeToOpenInstances(
        openInstances.map((instance) => ({ id: instance.id, date: instance.date.toDate() })),
        {
          amount: values.currency === definition!.currency ? amount : null,
          dayOfMonth: isMonthly && values.frequency === definition!.frequency ? dayOfMonth : null,
        },
      ).catch(failed);
    }

    const name = values.name.trim();
    showToast(
      changed
        ? t(applyNow ? 'income.saved.updatedThisMonth' : 'income.saved.updatedNextMonth', { name })
        : t('income.saved.updated', { name }),
    );
    goBack('/income');
  }

  return (
    <ScreenScroll>
      <ModalHeader title={t('recurringIncome.editTitle')} />
      <RecurringIncomeForm
        mode="edit"
        initialValues={initialValues}
        defaultCurrency={defaultCurrency}
        currentMonth={currentMonth}
        submitLabel={t('common.saveChanges')}
        onSubmit={handleSubmit}
        onCancel={() => goBack('/income')}
      />
    </ScreenScroll>
  );
}
