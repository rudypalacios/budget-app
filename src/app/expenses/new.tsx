import { useTranslation } from 'react-i18next';

import { ExpenseForm, type ExpenseFormValues } from '@/components/expense-form';
import { ModalHeader } from '@/components/modal-header';
import { ScreenScroll } from '@/components/screen-scroll';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { parseAmountInput } from '@/lib/currency-input';
import { goBack } from '@/lib/navigation';
import { endForNewDefinition } from '@/lib/recurring-expense-rules';
import { resolveRemainder } from '@/lib/statement-remainder';
import { getConfiguredRate } from '@/store/currencies';
import { addExpense } from '@/store/expenses';
import { addRecurringExpense, useRecurringExpensesStore } from '@/store/recurring-expenses';
import { generateExpenseInstancesForDefinition } from '@/store/recurring-generation';
import { useSessionStore } from '@/store/session';
import { useUserSettingsStore } from '@/store/user-settings';

export default function NewExpenseScreen() {
  const { t } = useTranslation();
  const uid = useSessionStore((state) => state.uid);
  const defaultCurrency = useUserSettingsStore((state) => state.data?.defaultCurrency ?? 'GTQ');
  const isOnline = useNetworkStatus();

  async function handleSubmit(values: ExpenseFormValues) {
    const currency = values.currency;
    const { exchangeRateToDefault, rateSource } = getConfiguredRate(currency, defaultCurrency);

    if (values.isRecurring) {
      if (!uid) return;
      const startDate = new Date();
      const categoryId = values.categoryId;
      const amount = parseAmountInput(values.amount);
      const dueDay = Number(values.dueDay);
      const { fixedAmount, isStatementRemainder } = values.rules;
      const recurrenceEnd = endForNewDefinition(values.rules, startDate);

      const id = await addRecurringExpense({
        name: values.name,
        categoryId,
        amount,
        currency,
        exchangeRateToDefault,
        dueDay,
        startDate,
        recurringGroupId: values.recurringGroupId,
        fixedAmount,
        isStatementRemainder,
        recurrenceEnd,
      });
      // Generate this period's instance immediately rather than waiting for
      // the next catch-up scan (src/app/_layout.tsx runs one on launch,
      // foreground-resume, and reconnect) — but only while online: this call
      // reads via getDocs(), which never resolves offline (no cached
      // fallback for a one-shot query), so awaiting it here would hang the
      // Save button indefinitely. Skipping it offline is safe — the
      // definition write above is already queued locally either way, and
      // the next resume/reconnect catch-up scan generates the missing
      // instance once back online.
      if (isOnline) {
        await generateExpenseInstancesForDefinition(
          uid,
          {
            id,
            categoryId,
            name: values.name,
            currency,
            exchangeRateToDefault,
            // For a remainder what was typed is the statement total; the
            // instance's amount is what the group's other members leave.
            amount: isStatementRemainder
              ? resolveRemainder(
                  {
                    id,
                    amount: 0,
                    currency,
                    exchangeRateToDefault,
                    recurringGroupId: values.recurringGroupId,
                    lifecycleState: 'active',
                    statementTotal: amount,
                  },
                  useRecurringExpensesStore.getState().items,
                  defaultCurrency,
                ).amount
              : amount,
            dueDay,
            startDate,
            recurringGroupId: values.recurringGroupId,
            recurrenceEnd,
          },
          new Date(),
        );
      }
    } else {
      addExpense({
        name: values.name,
        categoryId: values.categoryId,
        amount: parseAmountInput(values.amount),
        currency,
        exchangeRateToDefault,
        rateSource,
        // isValid requires values.date to be set on the one-time branch —
        // the fallback here only guards the type, it's never actually hit.
        date: values.date ?? new Date(),
        paid: values.paid,
      });
    }
    goBack('/expenses');
  }

  return (
    <ScreenScroll>
      <ModalHeader title={t('expenses.addTitle')} />
      <ExpenseForm
        defaultCurrency={defaultCurrency}
        submitLabel={t('common.save')}
        onSubmit={handleSubmit}
        onCancel={() => goBack('/expenses')}
      />
    </ScreenScroll>
  );
}
