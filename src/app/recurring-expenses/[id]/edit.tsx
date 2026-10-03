import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ModalHeader } from '@/components/modal-header';
import {
  RecurringExpenseForm,
  type RecurringExpenseFormValues,
} from '@/components/recurring-expense-form';
import { ScreenScroll } from '@/components/screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { parseAmountInput } from '@/lib/currency-input';
import { goBack } from '@/lib/navigation';
import { recurrenceEndFromStored } from '@/lib/recurrence-end';
import {
  changesPayments,
  currentMonthState,
  openInstanceThisMonth,
  type InstanceChange,
} from '@/lib/expense-instances';
import { roundMoney } from '@/lib/money';
import { endForEditedDefinition, rulesFromDefinition } from '@/lib/recurring-expense-rules';
import { getConfiguredRate } from '@/store/currencies';
import { applyChangeToOpenInstance, useExpensesStore } from '@/store/expenses';
import { updateRecurringExpense, useRecurringExpensesStore } from '@/store/recurring-expenses';
import { syncOpenRemainderInstances } from '@/store/statement-remainder-sync';
import { showToast } from '@/store/toast';
import { useUserSettingsStore } from '@/store/user-settings';

export default function EditRecurringExpenseScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const items = useRecurringExpensesStore((state) => state.items);
  const expenses = useExpensesStore((state) => state.items);
  const definition = items.find((item) => item.id === id);
  const defaultCurrency = useUserSettingsStore((state) => state.data?.defaultCurrency ?? 'GTQ');

  if (!definition) {
    return (
      <ScreenScroll>
        <ModalHeader title={t('recurringExpense.notFoundTitle')} />
        <ThemedText>{t('recurringExpense.notFoundBody')}</ThemedText>
      </ScreenScroll>
    );
  }

  const now = new Date();
  const initialRules = rulesFromDefinition(definition, now);
  const currentMonth = currentMonthState(id, expenses, now);
  const openInstance = openInstanceThisMonth(id, expenses, now);
  const beforeGroupId = definition.recurringGroupId ?? null;
  // What the user typed last time: for a remainder, its statement total.
  const beforeAmount = initialRules.isStatementRemainder
    ? (definition.statementTotal ?? 0)
    : definition.amount;

  function handleSubmit(values: RecurringExpenseFormValues) {
    // Per data-model.md §5: editing amount/dueDay/currency here only takes
    // effect starting with the next generation cycle — already-generated
    // instances keep their own budgetedAmount/budgetedCurrency snapshot —
    // unless "also apply to this month" is ticked, which puts the change on
    // this month's open instance as well.
    const { exchangeRateToDefault } = getConfiguredRate(values.currency, defaultCurrency);
    const { fixedAmount, isStatementRemainder } = values.rules;
    const typedAmount = roundMoney(parseAmountInput(values.amount), values.currency);
    const dueDay = Number(values.dueDay);
    const afterGroupId = values.recurringGroupId;

    const failed = (error: unknown) => {
      showToast(t('recurringExpense.saveFailed'));
      console.warn('[recurring-expense-edit] save failed:', error);
    };

    updateRecurringExpense(id, {
      name: values.name,
      categoryId: values.categoryId,
      amount: typedAmount,
      dueDay,
      currency: values.currency,
      exchangeRateToDefault,
      recurringGroupId: afterGroupId,
      fixedAmount,
      isStatementRemainder,
      recurrenceEnd: endForEditedDefinition(
        values.rules,
        recurrenceEndFromStored(definition!.recurrenceEnd),
        initialRules.endCount,
        now,
      ),
    }).catch(failed);

    const changed =
      changesPayments(
        {
          amount: roundMoney(beforeAmount, definition!.currency),
          currency: definition!.currency,
          dueDay: definition!.dueDay,
          recurringGroupId: beforeGroupId,
        },
        { amount: typedAmount, currency: values.currency, dueDay, recurringGroupId: afterGroupId },
      ) || initialRules.isStatementRemainder !== isStatementRemainder;

    const applyNow = values.applyToCurrentMonth && !!openInstance;
    if (applyNow && openInstance) {
      // A remainder's amount is derived, so it's never copied: the sync below
      // works it out. Neither is an amount in a different currency, since an
      // instance keeps the currency it was written with.
      const change: InstanceChange = {
        ...(!isStatementRemainder &&
        values.currency === definition!.currency &&
        typedAmount !== roundMoney(beforeAmount, definition!.currency)
          ? { amount: typedAmount }
          : {}),
        ...(dueDay !== definition!.dueDay ? { dueDay } : {}),
        ...(afterGroupId !== beforeGroupId ? { recurringGroupId: afterGroupId } : {}),
      };
      if (Object.keys(change).length > 0) {
        applyChangeToOpenInstance(openInstance.id, openInstance.date.toDate(), change).catch(
          failed,
        );
      }
      // The group's remainder follows whatever members just changed.
      syncOpenRemainderInstances([beforeGroupId, afterGroupId], now, {
        [id]: {
          amount: isStatementRemainder ? 0 : typedAmount,
          currency: values.currency,
          exchangeRateToDefault,
          recurringGroupId: afterGroupId,
          isStatementRemainder,
          statementTotal: isStatementRemainder ? typedAmount : null,
        },
      }).catch(failed);
    }

    const name = values.name.trim();
    showToast(
      changed
        ? t(
            applyNow
              ? 'recurringExpense.saved.updatedThisMonth'
              : 'recurringExpense.saved.updatedNextMonth',
            { name },
          )
        : t('recurringExpense.saved.updated', { name }),
    );
    goBack('/expenses');
  }

  const initialValues: RecurringExpenseFormValues = {
    name: definition.name,
    // A remainder is edited through its statement total — its amount is
    // derived and stored as 0.
    amount: String(beforeAmount),
    categoryId: definition.categoryId,
    dueDay: String(definition.dueDay),
    currency: definition.currency,
    // Pre-Stage-18 definitions have no recurringGroupId field at all; passing
    // undefined through to updateDoc() would make the save fail.
    recurringGroupId: beforeGroupId,
    rules: initialRules,
    applyToCurrentMonth: false,
  };

  return (
    <ScreenScroll>
      <ModalHeader title={t('recurringExpense.editTitle')} />
      <RecurringExpenseForm
        initialValues={initialValues}
        editingId={id}
        currentMonth={currentMonth}
        defaultCurrency={defaultCurrency}
        submitLabel={t('common.saveChanges')}
        onSubmit={handleSubmit}
        onCancel={() => goBack('/expenses')}
      />
    </ScreenScroll>
  );
}
