import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ExpenseForm, type ExpenseFormValues } from '@/components/expense-form';
import { ModalHeader } from '@/components/modal-header';
import { ScreenScroll } from '@/components/screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { parseAmountInput } from '@/lib/currency-input';
import { getExpenseAmount } from '@/lib/payments-dashboard';
import { goBack } from '@/lib/navigation';
import { BLANK_RECURRING_RULES } from '@/lib/recurring-expense-rules';
import { setExpensePaid, toTimestamp, updateExpense, useExpensesStore } from '@/store/expenses';

export default function EditExpenseScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const items = useExpensesStore((state) => state.items);
  const expense = items.find((item) => item.id === id);

  if (!expense) {
    return (
      <ScreenScroll>
        <ModalHeader title={t('expenses.notFoundTitle')} />
        <ThemedText>{t('expenses.notFoundBody')}</ThemedText>
      </ScreenScroll>
    );
  }

  const handleSubmit = (values: ExpenseFormValues) => {
    updateExpense(id, {
      name: values.name,
      categoryId: values.categoryId,
      amount: parseAmountInput(values.amount),
      // Only meaningful for a one-time expense (the only case the form
      // exposes this field for) — values.date is guaranteed non-null there.
      date: toTimestamp(values.date ?? expense.date.toDate()),
    });
    if (values.paid !== expense.paid) {
      setExpensePaid(id, values.paid);
    }
    goBack('/expenses');
  };

  const initialValues: ExpenseFormValues = {
    name: expense.name,
    amount: String(getExpenseAmount(expense)),
    categoryId: expense.categoryId,
    isRecurring: expense.kind === 'recurringInstance',
    dueDay: String(expense.date.toDate().getDate()),
    paid: expense.paid,
    date: expense.date.toDate(),
    currency: expense.currency,
    // Unused here — the group picker only renders when creating a brand-new
    // recurring definition (see ExpenseForm's render condition); this
    // screen's disableRecurringToggle always hides it. Kept accurate anyway
    // rather than hardcoding null, in case a future edit-path change needs it.
    recurringGroupId: expense.recurringGroupId,
    // A single expense has no recurrence rules to edit.
    rules: BLANK_RECURRING_RULES,
  };

  return (
    <ScreenScroll>
      <ModalHeader title={t('expenses.editTitle')} />
      <ExpenseForm
        initialValues={initialValues}
        defaultCurrency={expense.currency}
        submitLabel={t('common.saveChanges')}
        onSubmit={handleSubmit}
        onCancel={() => goBack('/expenses')}
        disableRecurringToggle
        disableCurrencyEdit
      />
    </ScreenScroll>
  );
}
