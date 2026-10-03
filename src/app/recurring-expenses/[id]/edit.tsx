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
import { endForEditedDefinition, rulesFromDefinition } from '@/lib/recurring-expense-rules';
import { getConfiguredRate } from '@/store/currencies';
import { updateRecurringExpense, useRecurringExpensesStore } from '@/store/recurring-expenses';
import { useUserSettingsStore } from '@/store/user-settings';

export default function EditRecurringExpenseScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const items = useRecurringExpensesStore((state) => state.items);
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

  function handleSubmit(values: RecurringExpenseFormValues) {
    // Per data-model.md §5: editing amount/dueDay/currency here only takes
    // effect starting with the next generation cycle — already-generated
    // instances keep their own budgetedAmount/budgetedCurrency snapshot.
    const { exchangeRateToDefault } = getConfiguredRate(values.currency, defaultCurrency);
    const { fixedAmount, isStatementRemainder } = values.rules;
    updateRecurringExpense(id, {
      name: values.name,
      categoryId: values.categoryId,
      amount: parseAmountInput(values.amount),
      dueDay: Number(values.dueDay),
      currency: values.currency,
      exchangeRateToDefault,
      recurringGroupId: values.recurringGroupId,
      fixedAmount,
      isStatementRemainder,
      recurrenceEnd: endForEditedDefinition(
        values.rules,
        recurrenceEndFromStored(definition!.recurrenceEnd),
        initialRules.endCount,
        new Date(),
      ),
    });
    goBack('/expenses');
  }

  const initialRules = rulesFromDefinition(definition, new Date());
  const initialValues: RecurringExpenseFormValues = {
    name: definition.name,
    // A remainder is edited through its statement total — its amount is
    // derived and stored as 0.
    amount: String(
      initialRules.isStatementRemainder ? (definition.statementTotal ?? '') : definition.amount,
    ),
    categoryId: definition.categoryId,
    dueDay: String(definition.dueDay),
    currency: definition.currency,
    // Pre-Stage-18 definitions have no recurringGroupId field at all; passing
    // undefined through to updateDoc() would make the save fail.
    recurringGroupId: definition.recurringGroupId ?? null,
    rules: initialRules,
  };

  return (
    <ScreenScroll>
      <ModalHeader title={t('recurringExpense.editTitle')} />
      <RecurringExpenseForm
        initialValues={initialValues}
        editingId={id}
        defaultCurrency={defaultCurrency}
        submitLabel={t('common.saveChanges')}
        onSubmit={handleSubmit}
        onCancel={() => goBack('/expenses')}
      />
    </ScreenScroll>
  );
}
